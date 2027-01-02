if (typeof (globalThis as any).__dirname === 'string' && (globalThis as any).__dirname === '.') {
  (globalThis as any).__dirname = process.cwd();
}
process.env.DISABLE_HMR = 'true';

import express from 'express';
import path from 'path';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import zlib from 'zlib';
import {
  db,
  initDatabase,
  checkpointDatabase,
  getResolvedDatabasePath,
  checkDatabaseHealth,
  createConsistentDatabaseSnapshot,
  verifySqliteFileIntegrity,
} from './src/db';
import {
  transactions,
  investments,
  backupLogs,
  appSettings,
  accounts,
  accountBalanceSnapshots,
  accountHoldings,
  transactionSplits,
} from './src/db/schema';
import {
  isCreditCardPaymentTransaction,
  isSelfTransferOrSelfZelle,
  isInvestmentTransferOrTrade,
  isRealEstatePurchaseOrEscrowTransfer,
  cleanTransactionName,
} from './src/lib/transactionUtils';
import { eq, desc, like, or, inArray, and, gte, lte, sql } from 'drizzle-orm';
import fs from 'fs';
import crypto from 'crypto';
import { execFile } from 'child_process';
import util from 'util';
const execFileAsync = util.promisify(execFile);
import * as archiverModule from 'archiver';
import {
  assertSafeGitBranch,
  assertSafeSimpleFinUrl,
  buildEphemeralGitEnv,
  buildSanitizedChildEnv,
  createEncryptedBackupFile,
  createRateLimiter,
  decryptBufferAesGcm,
  decryptSecretValue,
  encryptSecretValue,
  getConfiguredEncryptionPassphrase,
  getEncryptionKeyStatus,
  isLoopbackAddress,
  isPlaceholderSecret,
  pruneBackupFiles,
  safeClientError,
  sanitizeGitHubRepoUrl,
  sanitizeGitOutput,
  stripDangerousKeys,
  stripLegacyPlaidTokens,
} from './src/server/security';
import { registerAuthMiddlewareAndRoutes } from './src/server/auth';
import {
  finishSyncRun,
  getAuditLogs,
  getLastSyncRun,
  recordAuditEvent,
  startSyncRun,
} from './src/server/audit';
import {
  accountPatchSchema,
  accountSettingsSchema,
  backupRestoreSchema,
  backupVerifySchema,
  bulkCategorySchema,
  categoryRuleCreateSchema,
  categoryRulesSyncSchema,
  categoryUpdateSchema,
  layoutSaveSchema,
  manualAccountCreateSchema,
  manualAccountUpdateSchema,
  receiptUploadJsonSchema,
  transactionImportSchema,
  transactionSplitsPutSchema,
  validateBody,
} from './src/server/validation';
import {
  MAX_RECEIPT_BYTES,
  deleteEncryptedReceipt,
  listReceiptAttachments,
  readDecryptedReceipt,
  saveEncryptedReceipt,
} from './src/server/receipts';
import {
  buildDeterministicImportId,
  buildImportDedupKey,
  parseCsvTransactions,
  parseOfxTransactions,
} from './src/server/csvImport';
import {
  createManualAccount,
  deleteManualAccount,
  updateManualAccount,
} from './src/server/manualAccounts';
import {
  deleteSplitsForTransaction,
  getAllTransactionSplitsMap,
  getSplitsForTransaction,
  replaceSplitsForTransaction,
} from './src/server/splits';
import { buildTaxPacketEntries } from './src/server/taxPacket';

function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function createZipArchive(options: any = {}) {
  const mod: any = archiverModule;
  if (typeof mod === 'function') return mod('zip', options);
  if (mod.default && typeof mod.default === 'function') return mod.default('zip', options);
  if (mod.ZipArchive) return new mod.ZipArchive(options);
  if (mod.Archiver) return new mod.Archiver('zip', options);
  throw new Error('Unsupported zip archive engine');
}

function createTarArchive(options: any = {}) {
  const mod: any = archiverModule;
  if (typeof mod === 'function') return mod('tar', options);
  if (mod.default && typeof mod.default === 'function') return mod.default('tar', options);
  if (mod.TarArchive) return new mod.TarArchive(options);
  if (mod.Archiver) return new mod.Archiver('tar', options);
  throw new Error('Unsupported tar archive engine');
}

// Strict allowlist for opt-in project exports (never includes .env*, docker-compose.yml, tailscale-state, db/, backups/)
const SAFE_PROJECT_EXPORT_GLOBS = [
  'src/**/*',
  'public/**/*',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'server.ts',
  'Dockerfile',
  '.gitignore',
  '.dockerignore',
  'README.md',
  'ZIMAOS_SETUP.md',
];

function isSafeHostnameForTemplate(candidate: string | undefined | null): boolean {
  if (!candidate) return false;
  const h = candidate.trim();
  if (!h || h.length > 253) return false;
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(h);
}

// Load .env if it exists
dotenv.config();

async function startServer() {
  await initDatabase();
  const app = express();
  app.disable('x-powered-by');
  // Trust X-Forwarded-* strictly from loopback proxies (e.g. Tailscale Serve sidecar)
  app.set('trust proxy', 'loopback');
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const HOST = (process.env.HOST || '0.0.0.0').trim();

  // Production security headers (strict zero-inline script CSP, zero external font egress, HSTS on HTTPS, COOP/CORP)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    const isHttps =
      req.secure ||
      (isLoopbackAddress(req.socket?.remoteAddress) &&
        String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase() === 'https');
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self' data:",
          "img-src 'self' data: blob:",
          "connect-src 'self'",
          "worker-src 'self'",
          "manifest-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "frame-ancestors 'self'",
        ].join('; ')
      );
    }
    next();
  });

  // Content-Type-safe async gzip compression for JSON API payloads (>= 1024 B)
  app.use((req, res, next) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!/\bgzip\b/i.test(acceptEnc)) return next();

    const origJson = res.json.bind(res);
    let jsonResponsePending = false;
    res.json = ((body: any) => {
      if (jsonResponsePending || res.headersSent || res.writableEnded) {
        return res;
      }
      if (res.getHeader('Content-Encoding')) {
        return origJson(body);
      }
      let jsonStr: string | undefined;
      try {
        jsonStr = JSON.stringify(body);
      } catch {
        return origJson(body);
      }
      if (!jsonStr || Buffer.byteLength(jsonStr, 'utf-8') < 1024) {
        return origJson(body);
      }
      jsonResponsePending = true;
      (res as any).__pfResponsePending = true;
      zlib.gzip(Buffer.from(jsonStr, 'utf-8'), { level: 6 }, (err, gz) => {
        if (res.headersSent || res.writableEnded) return;
        if (err) {
          jsonResponsePending = false;
          (res as any).__pfResponsePending = false;
          origJson(body);
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(gz.length));
        res.send(gz);
      });
      return res;
    }) as typeof res.json;

    next();
  });

  // Preserve raw bytes for HMAC webhook signature verification; cap standard JSON body size
  const jsonVerify = (req: any, _res: express.Response, buf: Buffer) => {
    req.rawBody = buf;
  };
  app.use('/api/receipts', bodyParser.raw({ type: ['application/pdf', 'image/*', 'application/octet-stream'], limit: '10mb' }));
  app.use('/api/receipts', bodyParser.json({ limit: '14mb', verify: jsonVerify }));
  app.use('/api/transactions/import', bodyParser.json({ limit: '12mb', verify: jsonVerify }));
  app.use('/api/account-settings', bodyParser.json({ limit: '5mb', verify: jsonVerify }));
  app.use(bodyParser.json({ limit: '1mb', verify: jsonVerify }));

  // Prevent browser/proxy HTTP caching of financial API responses (let each route set its own Content-Type)
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Fail-closed authentication, Tailscale allowlist, CSRF & WebAuthn Biometric Passkeys
  registerAuthMiddlewareAndRoutes(app);

  // Scoped rate limiters for sensitive endpoints
  const syncLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    maxRequests: 15,
    keyPrefix: 'sync',
    message: 'Too many sync requests. Please wait a moment before syncing again.',
  });
  const backupLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 5,
    keyPrefix: 'backup',
    message: 'Too many backup requests. Please wait before creating another backup.',
  });
  const systemLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 12,
    keyPrefix: 'system',
    message: 'Too many system update requests. Please wait a few minutes.',
  });
  const exportLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 4,
    keyPrefix: 'export',
    message: 'Too many export requests.',
  });
  const destructiveLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 3,
    keyPrefix: 'destructive',
    message: 'Too many destructive requests. Please wait before retrying.',
  });

  const isProjectExportEnabled = () => process.env.ENABLE_PROJECT_EXPORT === 'true';

  // --- 0. Project Download / NAS Export Endpoints (Disabled by default; allowlist-only when opted in) ---
  app.get('/api/export/project-zip', exportLimiter, (_req, res) => {
    if (!isProjectExportEnabled()) {
      return res.status(403).json({
        error: 'Project source export is disabled for security. Set ENABLE_PROJECT_EXPORT=true to opt in.',
      });
    }
    try {
      const archive = createZipArchive({ zlib: { level: 6 } });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="personal-finance-dashboard.zip"');

      res.on('close', () => {
        if (!res.writableEnded && typeof archive.abort === 'function') {
          archive.abort();
        }
      });

      archive.on('error', (err: any) => {
        console.error('Archiver error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: safeClientError(err, 'Archive creation failed') });
        }
      });

      archive.pipe(res);

      for (const pattern of SAFE_PROJECT_EXPORT_GLOBS) {
        archive.glob(pattern, {
          cwd: process.cwd(),
          dot: false,
          ignore: ['**/*.db', '**/*.db-*', '**/*.sqlite*', '**/*.enc', '**/.env', '**/.env.*'],
        });
      }
      const envExamplePath = path.join(process.cwd(), '.env.example');
      if (fs.existsSync(envExamplePath)) {
        archive.file(envExamplePath, { name: '.env.example' });
      }

      archive.finalize();
    } catch (err: any) {
      res.status(500).json({ error: safeClientError(err, 'Archive creation failed') });
    }
  });

  app.get('/api/export/project-tar', exportLimiter, (_req, res) => {
    if (!isProjectExportEnabled()) {
      return res.status(403).json({
        error: 'Project source export is disabled for security. Set ENABLE_PROJECT_EXPORT=true to opt in.',
      });
    }
    try {
      const archive = createTarArchive({ gzip: true, gzipOptions: { level: 6 } });

      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', 'attachment; filename="personal-finance-dashboard.tar.gz"');

      res.on('close', () => {
        if (!res.writableEnded && typeof archive.abort === 'function') {
          archive.abort();
        }
      });

      archive.on('error', (err: any) => {
        console.error('Tar archiver error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: safeClientError(err, 'Archive creation failed') });
        }
      });

      archive.pipe(res);

      for (const pattern of SAFE_PROJECT_EXPORT_GLOBS) {
        archive.glob(pattern, {
          cwd: process.cwd(),
          dot: false,
          ignore: ['**/*.db', '**/*.db-*', '**/*.sqlite*', '**/*.enc', '**/.env', '**/.env.*'],
        });
      }
      const envExamplePath = path.join(process.cwd(), '.env.example');
      if (fs.existsSync(envExamplePath)) {
        archive.file(envExamplePath, { name: '.env.example' });
      }

      archive.finalize();
    } catch (err: any) {
      res.status(500).json({ error: safeClientError(err, 'Archive creation failed') });
    }
  });

  app.get('/api/export/android-project-zip', exportLimiter, (req, res) => {
    if (!isProjectExportEnabled()) {
      return res.status(403).json({
        error: 'Project source export is disabled for security. Set ENABLE_PROJECT_EXPORT=true to opt in.',
      });
    }
    try {
      const archive = createZipArchive({ zlib: { level: 6 } });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="personal-finance-android-twa.zip"');

      res.on('close', () => {
        if (!res.writableEnded && typeof archive.abort === 'function') {
          archive.abort();
        }
      });

      archive.on('error', (err: any) => {
        console.error('Android Archiver error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: safeClientError(err, 'Android archive creation failed') });
        }
      });

      archive.pipe(res);

      const twaManifestPath = path.join(process.cwd(), 'twa-manifest.json');
      let host = 'personal-finance.your-tailnet.ts.net';
      if (process.env.APP_URL) {
        try {
          const parsedHost = new URL(process.env.APP_URL).hostname;
          if (isSafeHostnameForTemplate(parsedHost)) host = parsedHost;
        } catch {}
      } else if (req.hostname && req.hostname !== 'localhost' && isSafeHostnameForTemplate(req.hostname)) {
        host = req.hostname;
      } else if (fs.existsSync(twaManifestPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(twaManifestPath, 'utf-8'));
          if (raw.host && typeof raw.host === 'string' && isSafeHostnameForTemplate(raw.host)) {
            host = raw.host;
          }
        } catch (_) {}
      }

      const rootBuildGradle = `buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath 'com.android.tools.build:gradle:8.2.2'
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

task clean(type: Delete) {
    delete rootProject.buildDir
}
`;

      const appBuildGradle = `plugins {
    id 'com.android.application'
}

android {
    namespace 'com.personalfinance.dashboard'
    compileSdk 34

    defaultConfig {
        applicationId "com.personalfinance.dashboard"
        minSdk 21
        targetSdk 34
        versionCode 1
        versionName "1.0.0"

        manifestPlaceholders = [
            hostName: "${host}",
            defaultUrl: "https://${host}/",
            launcherName: "Finance",
            assetStatements: '[{ \\"relation\\": [\\"delegate_permission/common.handle_all_urls\\"], \\"target\\": {\\"namespace\\": \\"android_app\\", \\"package_name\\": \\"com.personalfinance.dashboard\\", \\"sha256_cert_fingerprints\\": [\\"\\"]}}]'
        ]
    }

    buildTypes {
        release {
            minifyEnabled true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.browser:browser:1.8.0'
    implementation 'com.google.androidbrowserhelper:androidbrowserhelper:2.5.0'
}
`;

      const settingsGradle = `rootProject.name = "Personal Finance"
include ':app'
`;

      const androidManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.personalfinance.dashboard">

    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="\${launcherName}"
        android:roundIcon="@mipmap/ic_launcher"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.NoTitleBar">

        <activity
            android:name="com.google.androidbrowserhelper.trusted.LauncherActivity"
            android:label="\${launcherName}"
            android:exported="true">

            <meta-data
                android:name="android.support.customtabs.trusted.DEFAULT_URL"
                android:value="\${defaultUrl}" />

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="https"
                    android:host="\${hostName}"
                    android:pathPrefix="/" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

      const githubWorkflow = `name: Build Android APK (TWA)

on:
  workflow_dispatch:

permissions: {}

jobs:
  build-android-apk:
    name: Build Android APK
    runs-on: ubuntu-latest
    permissions:
      contents: read

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4
        with:
          persist-credentials: false

      - name: Setup Java JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Build APK with Gradle
        run: |
          chmod +x ./gradlew || true
          ./gradlew assembleRelease

      - name: Upload APK Artifact to GitHub
        uses: actions/upload-artifact@v4
        with:
          name: personal-finance-android-apk
          path: app/build/outputs/apk/**/*.apk
          retention-days: 14
          if-no-files-found: warn
`;

      const readmeText = `# Personal Finance Android App (TWA)

This Android project wraps your private HTTPS Personal Finance origin (https://${host}/).
For most NAS setups, installing the PWA directly from Chrome over Tailscale Serve HTTPS is recommended.
`;

      archive.append(rootBuildGradle, { name: 'build.gradle' });
      archive.append(appBuildGradle, { name: 'app/build.gradle' });
      archive.append(settingsGradle, { name: 'settings.gradle' });
      archive.append(androidManifest, { name: 'app/src/main/AndroidManifest.xml' });
      archive.append(githubWorkflow, { name: '.github/workflows/build-apk.yml' });
      archive.append(readmeText, { name: 'README.md' });

      if (fs.existsSync(twaManifestPath)) {
        archive.file(twaManifestPath, { name: 'twa-manifest.json' });
      }

      const distIconPath = path.join(process.cwd(), 'dist', 'pwa-512x512.png');
      const pubIconPath = path.join(process.cwd(), 'public', 'pwa-512x512.png');
      const iconPath = fs.existsSync(distIconPath) ? distIconPath : pubIconPath;
      if (fs.existsSync(iconPath)) {
        archive.file(iconPath, { name: 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png' });
      }

      archive.finalize();
    } catch (err: any) {
      res.status(500).json({ error: safeClientError(err, 'Android archive creation failed') });
    }
  });

async function applyStoredRulesAndOverridesToDatabase() {
  try {
    const rules = await getLearnedCategoryRules();
    const overrides = await getCategoryOverrides();
    const allTxs = await db.select().from(transactions);
    const sortedRules = [...rules].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));

    const updates: { id: string; category: string }[] = [];
    for (const tx of allTxs) {
      if (overrides[tx.id]) {
        if (tx.category !== overrides[tx.id]) {
          updates.push({ id: tx.id, category: overrides[tx.id] });
        }
        continue;
      }

      // Priority 0 safeguard: real-estate / home purchases, escrow/title closings, and large capital wires -> Investment (excluded from Spending)
      if (isRealEstatePurchaseOrEscrowTransfer(tx)) {
        if (tx.category !== 'Investment') {
          updates.push({ id: tx.id, category: 'Investment' });
        }
        continue;
      }

      // Check explicit user-learned rules first (always honor user-trained rules)
      const matchedUserRule = sortedRules.find((r) => r.keyword && matchesMerchantKeyword(tx.description, r.keyword));
      if (matchedUserRule) {
        const targetCat = normalizeCategory(matchedUserRule.category);
        if (tx.category !== targetCat) {
          updates.push({ id: tx.id, category: targetCat });
        }
        continue;
      }

      const ruleCat = categorizeTransactionWithRules(tx.description, rules, tx.amount);
      if (tx.category === 'Travel' && ruleCat && ruleCat !== 'Travel') {
        // Repair transactions previously misclassified as Travel by unbounded substring regexes (e.g. 'avis' in Davis/Travis)
        updates.push({ id: tx.id, category: ruleCat });
      } else if (ruleCat && ruleCat !== 'Other' && ruleCat !== 'Needs Review' && tx.category !== ruleCat) {
        if (!tx.category || tx.category === 'Needs Review' || tx.category === 'uncategorized' || tx.category === 'unsure') {
          updates.push({ id: tx.id, category: ruleCat });
        }
      }
    }

    if (updates.length > 0) {
      await db.transaction(async (txDb) => {
        for (const u of updates) {
          await txDb.update(transactions).set({ category: u.category }).where(eq(transactions.id, u.id));
        }
      });
    }
  } catch (e) {
    console.error('Failed to apply stored rules and overrides to DB:', e);
  }
}

// --- 1. Database Endpoints ---
app.get('/api/transactions', async (req, res) => {
  try {
    const rawFrom = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const rawTo = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    const hasLimit = req.query.limit !== undefined;
    const hasOffset = req.query.offset !== undefined;
    const hasWindow = Boolean(rawFrom || rawTo || hasLimit || hasOffset);

    if (!hasWindow) {
      const allTxs = await db.select().from(transactions).orderBy(desc(transactions.date));
      res.setHeader('X-Total-Count', String(allTxs.length));
      return res.json(allTxs);
    }

    const conditions = [];
    if (rawFrom) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawFrom)) {
        return res.status(400).json({ error: 'Invalid "from" date (expected YYYY-MM-DD).' });
      }
      conditions.push(gte(transactions.date, rawFrom));
    }
    if (rawTo) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawTo)) {
        return res.status(400).json({ error: 'Invalid "to" date (expected YYYY-MM-DD).' });
      }
      conditions.push(lte(transactions.date, rawTo));
    }

    const whereClause =
      conditions.length === 0 ? undefined : conditions.length === 1 ? conditions[0] : and(...conditions);

    const limitNum = hasLimit ? Math.max(1, Math.min(2000, Math.floor(Number(req.query.limit) || 200))) : undefined;
    const offsetNum = hasOffset ? Math.max(0, Math.floor(Number(req.query.offset) || 0)) : undefined;

    const countRows = whereClause
      ? await db.select({ cnt: sql<number>`COUNT(*)` }).from(transactions).where(whereClause)
      : await db.select({ cnt: sql<number>`COUNT(*)` }).from(transactions);
    const totalCount = Number(countRows[0]?.cnt ?? 0);

    let query: any = db.select().from(transactions);
    if (whereClause) query = query.where(whereClause);
    query = query.orderBy(desc(transactions.date));
    if (limitNum !== undefined) query = query.limit(limitNum);
    if (offsetNum !== undefined) query = query.offset(offsetNum);

    const rows = await query;
    res.setHeader('X-Total-Count', String(totalCount));
    return res.json(rows);
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load transactions') });
  }
});

app.delete('/api/transactions/all', destructiveLimiter, async (req, res) => {
  try {
    if (req.body?.confirm !== 'DELETE_ALL_TRANSACTIONS') {
      return res.status(400).json({
        error: "Confirmation required: send { confirm: 'DELETE_ALL_TRANSACTIONS' } to clear all transactions.",
      });
    }
    await db.transaction(async (txDb) => {
      await txDb.delete(transactionSplits);
      await txDb.delete(transactions);
      const curRewards = await txDb
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'card_rewards_state'))
        .limit(1);
      if (curRewards[0]?.value) {
        try {
          const parsed = stripDangerousKeys(JSON.parse(curRewards[0].value));
          if (parsed && Array.isArray(parsed.usages)) {
            parsed.usages = parsed.usages.map((u: any) =>
              u && u.transactionId ? { ...u, transactionId: null } : u
            );
            parsed.updatedAt = Date.now();
            await txDb
              .insert(appSettings)
              .values({ key: 'card_rewards_state', value: JSON.stringify(parsed) })
              .onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(parsed) } });
          }
        } catch {}
      }
    });
    void recordAuditEvent('transactions.delete_all', req);
    res.json({ success: true, message: 'All transactions cleared.' });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to clear transactions') });
  }
});

// --- 1b. CSV / OFX / QFX Transaction Import ---
app.post('/api/transactions/import', syncLimiter, validateBody(transactionImportSchema), async (req, res) => {
  const runId = await startSyncRun('csv_import');
  try {
    const { accountId, accountName, format, content, columnMapping, defaultCategory } = req.body;
    const accRows = await db.select().from(accounts).where(eq(accounts.id, accountId)).limit(1);
    const resolvedAccountName = accRows[0]?.name || accountName || 'Imported Account';
    if (accRows.length === 0) {
      await finishSyncRun(runId, { status: 'error', errorMessage: 'Target account not found' });
      return res.status(404).json({ error: 'Target account not found. Create a manual account first or select an existing account.' });
    }

    const parsed =
      format === 'csv'
        ? parseCsvTransactions(content, columnMapping)
        : parseOfxTransactions(content);

    if (parsed.rows.length === 0) {
      await finishSyncRun(runId, { status: 'error', errorMessage: parsed.errors[0] || 'No valid rows' });
      return res.status(400).json({
        success: false,
        imported: 0,
        skippedDuplicates: 0,
        errors: parsed.errors.length > 0 ? parsed.errors : ['No valid transactions found to import.'],
        accountId,
      });
    }

    const [existingTxs, learnedRules] = await Promise.all([
      db.select({
        id: transactions.id,
        accountId: transactions.accountId,
        date: transactions.date,
        amount: transactions.amount,
        description: transactions.description,
      }).from(transactions).where(eq(transactions.accountId, accountId)),
      getLearnedCategoryRules(),
    ]);

    const existingIds = new Set(existingTxs.map((t) => t.id));
    const existingDedupKeys = new Set(
      existingTxs.map((t) => buildImportDedupKey(accountId, t.date, Number(t.amount), t.description))
    );
    const occurrenceCounts = new Map<string, number>();

    let imported = 0;
    let skippedDuplicates = 0;
    const nowTs = Date.now();
    const toInsert: (typeof transactions.$inferInsert)[] = [];

    for (const row of parsed.rows) {
      const dedupKey = buildImportDedupKey(accountId, row.date, row.amount, row.description);
      const occ = occurrenceCounts.get(dedupKey) ?? 0;
      occurrenceCounts.set(dedupKey, occ + 1);
      const deterministicId = buildDeterministicImportId(accountId, row, occ);

      if (existingIds.has(deterministicId) || existingDedupKeys.has(dedupKey)) {
        skippedDuplicates += 1;
        continue;
      }

      const rawCat = row.category || defaultCategory;
      const smartCat = categorizeTransactionWithRules(row.description, learnedRules, row.amount);
      const finalCategory = rawCat
        ? normalizeCategory(rawCat)
        : smartCat && smartCat !== 'Other'
          ? smartCat
          : 'Needs Review';

      toInsert.push({
        id: deterministicId,
        date: row.date,
        amount: row.amount,
        description: row.description,
        category: finalCategory,
        accountName: resolvedAccountName,
        accountId,
        status: row.status || 'POSTED',
        createdAt: nowTs,
      });
      existingIds.add(deterministicId);
      existingDedupKeys.add(dedupKey);
    }

    if (toInsert.length > 0) {
      await db.transaction(async (txDb) => {
        for (const item of toInsert) {
          await txDb.insert(transactions).values(item).onConflictDoNothing();
          imported += 1;
        }
      });
    }

    await finishSyncRun(runId, {
      status: parsed.errors.length > 0 ? 'partial' : 'success',
      accountsCount: 1,
      transactionsAdded: imported,
    });
    void recordAuditEvent('transactions.import', req, {
      accountId,
      format,
      imported,
      skippedDuplicates,
      errorCount: parsed.errors.length,
    });

    return res.json({
      success: true,
      imported,
      skippedDuplicates,
      errors: parsed.errors,
      accountId,
    });
  } catch (error: any) {
    await finishSyncRun(runId, { status: 'error', errorMessage: error?.message || 'Import failed' });
    return res.status(500).json({ error: safeClientError(error, 'Failed to import transactions.') });
  }
});

// --- 1c. Transaction Splits API ---
app.get('/api/transactions/:id/splits', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid transaction ID is required.' });
    }
    const result = await getSplitsForTransaction(id);
    if (!result) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to load transaction splits.') });
  }
});

app.put('/api/transactions/:id/splits', validateBody(transactionSplitsPutSchema), async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid transaction ID is required.' });
    }
    const result = await replaceSplitsForTransaction(id, req.body.splits, normalizeCategory);
    void recordAuditEvent('transactions.split.update', req, {
      transactionId: id,
      parts: result.splits.length,
      totalAmount: result.totalAmount,
    });
    return res.json({ success: true, ...result });
  } catch (error: any) {
    const status = Number(error?.status) === 404 ? 404 : Number(error?.status) === 400 ? 400 : 500;
    return res.status(status).json({
      error: status < 500 ? error.message : safeClientError(error, 'Failed to save transaction splits.'),
    });
  }
});

app.delete('/api/transactions/:id/splits', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid transaction ID is required.' });
    }
    const deleted = await deleteSplitsForTransaction(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    void recordAuditEvent('transactions.split.delete', req, { transactionId: id });
    return res.json({ success: true, transactionId: id });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to clear transaction splits.') });
  }
});

// --- 1d. Audit Logs Endpoint ---
app.get('/api/audit-logs', async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 100;
    const logs = await getAuditLogs(limit);
    return res.json({ logs });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to load audit logs.') });
  }
});

// --- 1e. Encrypted Binary Receipts API ---
app.get('/api/receipts', async (req, res) => {
  try {
    const propertyId = typeof req.query.propertyId === 'string' && req.query.propertyId.trim() ? req.query.propertyId.trim() : undefined;
    const upgradeId = typeof req.query.upgradeId === 'string' && req.query.upgradeId.trim() ? req.query.upgradeId.trim() : undefined;
    const receipts = await listReceiptAttachments({ propertyId, upgradeId });
    return res.json({ receipts });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to list receipts.') });
  }
});

app.post('/api/receipts', async (req, res) => {
  try {
    let filename = '';
    let buffer: Buffer | null = null;
    let propertyId: string | null = null;
    let upgradeId: string | null = null;

    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
      filename = typeof req.query.filename === 'string' ? req.query.filename : 'receipt';
      propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId : null;
      upgradeId = typeof req.query.upgradeId === 'string' ? req.query.upgradeId : null;
    } else {
      const parsed = receiptUploadJsonSchema.safeParse(stripDangerousKeys(req.body ?? {}));
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid receipt payload.' });
      }
      filename = parsed.data.filename;
      propertyId = parsed.data.propertyId ?? null;
      upgradeId = parsed.data.upgradeId ?? null;
      const rawB64 = parsed.data.dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
      buffer = Buffer.from(rawB64, 'base64');
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Receipt file content is empty.' });
    }
    if (buffer.length > MAX_RECEIPT_BYTES) {
      return res.status(413).json({ error: 'Receipt exceeds the 10 MB maximum file size.' });
    }

    const meta = await saveEncryptedReceipt({ filename, buffer, propertyId, upgradeId });
    void recordAuditEvent('receipt.upload', req, {
      id: meta.id,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
      propertyId: meta.propertyId,
    });
    return res.status(201).json(meta);
  } catch (error: any) {
    const status = Number(error?.status);
    if (status === 400 || status === 413) {
      return res.status(status).json({ error: error.message });
    }
    return res.status(500).json({ error: safeClientError(error, 'Failed to store encrypted receipt.') });
  }
});

app.get('/api/receipts/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Invalid receipt ID.' });
    }
    const result = await readDecryptedReceipt(id);
    if (!result) {
      return res.status(404).json({ error: 'Receipt not found.' });
    }
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${result.meta.filename.replace(/"/g, '')}"`);
    res.setHeader('Content-Length', String(result.bytes.length));
    return res.send(result.bytes);
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to read encrypted receipt.') });
  }
});

app.delete('/api/receipts/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Invalid receipt ID.' });
    }
    const deleted = await deleteEncryptedReceipt(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Receipt not found.' });
    }
    void recordAuditEvent('receipt.delete', req, { id });
    return res.json({ success: true, id });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to delete receipt.') });
  }
});

// --- 1f. CPA / Tax Packet Streaming ZIP Export ---
app.get('/api/export/tax-packet', exportLimiter, async (req, res) => {
  try {
    const currentYear = new Date().getUTCFullYear();
    const rawYear = Number(req.query.year || currentYear);
    if (!Number.isInteger(rawYear) || rawYear < 2000 || rawYear > currentYear + 1) {
      return res.status(400).json({ error: `Invalid tax year (expected 2000–${currentYear + 1}).` });
    }

    const packet = await buildTaxPacketEntries(rawYear);
    const archive = createZipArchive({ zlib: { level: 6 } });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="personal-finance-tax-packet-${rawYear}.zip"`);

    res.on('close', () => {
      if (!res.writableEnded && typeof archive.abort === 'function') {
        archive.abort();
      }
    });

    archive.on('error', (err: any) => {
      console.error('Tax packet archiver error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: safeClientError(err, 'Tax packet export failed.') });
      }
    });

    archive.pipe(res);
    for (const file of packet.files) {
      archive.append(file.data, { name: file.name });
    }
    void recordAuditEvent('export.tax_packet', req, packet.summary);
    await archive.finalize();
  } catch (error: any) {
    if (!res.headersSent) {
      res.status(500).json({ error: safeClientError(error, 'Failed to generate tax packet.') });
    }
  }
});

function getLocalDateKey(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function upsertAccountSnapshots(accs: { id: string; balance: number }[], executor: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0] = db) {
  if (accs.length === 0) return;
  const dateKey = getLocalDateKey();
  const nowTs = Date.now();
  const runUpserts = async (txDb: any) => {
    for (const acc of accs) {
      const bal = Number(acc.balance);
      if (!acc.id || isNaN(bal)) continue;
      const snapId = `${acc.id}_${dateKey}`;
      await txDb.insert(accountBalanceSnapshots).values({
        id: snapId,
        accountId: String(acc.id),
        date: dateKey,
        balance: bal,
        updatedAt: nowTs,
      }).onConflictDoUpdate({
        target: accountBalanceSnapshots.id,
        set: {
          balance: bal,
          updatedAt: nowTs,
        },
      });
    }
  };
  if (executor === db) {
    await db.transaction(runUpserts);
  } else {
    await runUpserts(executor);
  }
}

async function loadAccountsWithHoldings() {
  const [allAccs, allHoldings] = await Promise.all([
    db.select().from(accounts),
    db.select().from(accountHoldings).catch((err) => {
      console.warn('[loadAccountsWithHoldings] Failed to load account holdings:', err?.message || err);
      return [];
    }),
  ]);
  const holdingsByAccount = new Map<string, any[]>();
  for (const h of allHoldings) {
    const list = holdingsByAccount.get(h.accountId) || [];
    list.push({
      id: h.id,
      symbol: h.symbol || null,
      description: h.description,
      shares: h.shares != null ? Number(h.shares) : null,
      marketValue: Number(h.marketValue) || 0,
      costBasis: h.costBasis != null && Number.isFinite(Number(h.costBasis)) ? Number(h.costBasis) : null,
      purchasePrice: h.purchasePrice != null && Number.isFinite(Number(h.purchasePrice)) ? Number(h.purchasePrice) : null,
      currency: h.currency || 'USD',
      updatedAt: h.updatedAt,
    });
    holdingsByAccount.set(h.accountId, list);
  }
  for (const list of holdingsByAccount.values()) {
    list.sort((a, b) => (b.marketValue || 0) - (a.marketValue || 0));
  }
  return allAccs.map((acc) => ({
    ...acc,
    holdings: holdingsByAccount.get(acc.id) || [],
  }));
}

app.get('/api/accounts', async (req, res) => {
  try {
    const enriched = await loadAccountsWithHoldings();
    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load accounts') });
  }
});

app.get('/api/account-snapshots', async (req, res) => {
  try {
    const todayStr = getLocalDateKey();
    let snaps = await db.select().from(accountBalanceSnapshots);
    const hasTodaySnap = snaps.some((s) => s.date === todayStr);
    if (!hasTodaySnap) {
      const allAccs = await db.select().from(accounts);
      if (allAccs.length > 0) {
        await upsertAccountSnapshots(allAccs.map(a => ({ id: a.id, balance: Number(a.balance) || 0 })));
        snaps = await db.select().from(accountBalanceSnapshots);
      }
    }
    snaps.sort((a, b) => a.date.localeCompare(b.date));
    res.json(snaps.map(s => ({
      accountId: s.accountId,
      date: s.date,
      balance: Number(s.balance),
    })));
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load account snapshots') });
  }
});

// --- 1g. Manual Asset & Liability Accounts CRUD ---
app.post('/api/accounts/manual', validateBody(manualAccountCreateSchema), async (req, res) => {
  try {
    const account = await createManualAccount(req.body);
    void recordAuditEvent('account.manual.create', req, {
      id: account.id,
      manualKind: account.manualKind,
      balance: account.balance,
    });
    return res.status(201).json({ success: true, account });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to create manual account.') });
  }
});

app.patch('/api/accounts/manual/:id', validateBody(manualAccountUpdateSchema), async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid account ID is required.' });
    }
    const account = await updateManualAccount(id, req.body);
    if (!account) {
      return res.status(404).json({ error: 'Manual account not found.' });
    }
    void recordAuditEvent('account.manual.update', req, {
      id: account.id,
      manualKind: account.manualKind,
      balance: account.balance,
    });
    return res.json({ success: true, account });
  } catch (error: any) {
    if (Number(error?.status) === 400) {
      return res.status(400).json({ error: error.message });
    }
    return res.status(500).json({ error: safeClientError(error, 'Failed to update manual account.') });
  }
});

app.delete('/api/accounts/manual/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid account ID is required.' });
    }
    const deleted = await deleteManualAccount(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Manual account not found.' });
    }
    try {
      const curRewards = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'card_rewards_state'))
        .limit(1);
      if (curRewards[0]?.value) {
        const parsed = stripDangerousKeys(JSON.parse(curRewards[0].value));
        if (parsed && Array.isArray(parsed.cards)) {
          let touched = false;
          parsed.cards = parsed.cards.map((c: any) => {
            if (c && c.linkedAccountId === id) {
              touched = true;
              return { ...c, linkedAccountId: null };
            }
            return c;
          });
          if (touched) {
            parsed.updatedAt = Date.now();
            await db
              .insert(appSettings)
              .values({ key: 'card_rewards_state', value: JSON.stringify(parsed) })
              .onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(parsed) } });
          }
        }
      }
    } catch {}
    void recordAuditEvent('account.manual.delete', req, { id });
    return res.json({ success: true, id });
  } catch (error: any) {
    if (Number(error?.status) === 400) {
      return res.status(400).json({ error: error.message });
    }
    return res.status(500).json({ error: safeClientError(error, 'Failed to delete manual account.') });
  }
});

app.patch('/api/accounts/:id', validateBody(accountPatchSchema), async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const { name } = req.body;
    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid account ID is required' });
    }
    const newName = name.trim();

    // Find current account to get old name (do not insert arbitrary nonexistent accounts)
    const existing = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const oldName = existing[0].name;
    await db.transaction(async (txDb) => {
      await txDb.update(accounts).set({ name: newName }).where(eq(accounts.id, id));
      if (oldName && oldName !== newName) {
        await txDb.update(transactions).set({ accountName: newName }).where(
          or(eq(transactions.accountId, id), eq(transactions.accountName, oldName))
        );
      } else {
        await txDb.update(transactions).set({ accountName: newName }).where(eq(transactions.accountId, id));
      }

      // Persist rename in custom_account_names so subsequent SimpleFIN syncs never revert it
      const existingNamesRow = await txDb
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'custom_account_names'))
        .limit(1);
      let customNamesMap: Record<string, string> = {};
      if (existingNamesRow.length > 0 && existingNamesRow[0].value) {
        try {
          const parsed = JSON.parse(existingNamesRow[0].value);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            customNamesMap = stripDangerousKeys(parsed);
          }
        } catch {}
      }
      customNamesMap[id] = newName;
      const serialized = JSON.stringify(customNamesMap);
      await txDb
        .insert(appSettings)
        .values({ key: 'custom_account_names', value: serialized })
        .onConflictDoUpdate({ target: appSettings.key, set: { value: serialized } });
    });

    res.json({ success: true, id, name: newName });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to update account') });
  }
});

app.get('/api/investments', async (req, res) => {
  try {
    const allInvs = await db.select().from(investments).orderBy(desc(investments.month));
    res.json(allInvs);
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load investments') });
  }
});

// --- 2. Hybrid Rule Learner (Smart Categorization) ---
interface LearnedCategoryRule {
  id: string;
  keyword: string;
  category: string;
  learnedAt: number;
}

function getRulesBackupPath(): string {
  return path.join(path.dirname(getResolvedDatabasePath()), 'learned_rules_backup.json');
}

function getOverridesBackupPath(): string {
  return path.join(path.dirname(getResolvedDatabasePath()), 'category_overrides_backup.json');
}

let categoryOverrideMutationQueue: Promise<unknown> = Promise.resolve();
function withCategoryOverrideLock<T>(task: () => Promise<T>): Promise<T> {
  const next = categoryOverrideMutationQueue.then(task, task);
  categoryOverrideMutationQueue = next.catch(() => {});
  return next;
}

let learnedRulesMutationQueue: Promise<unknown> = Promise.resolve();
function withLearnedRulesLock<T>(task: () => Promise<T>): Promise<T> {
  const next = learnedRulesMutationQueue.then(task, task);
  learnedRulesMutationQueue = next.catch(() => {});
  return next;
}

async function getLearnedCategoryRules(): Promise<LearnedCategoryRule[]> {
  try {
    const saved = await db.select().from(appSettings).where(eq(appSettings.key, 'finance_learned_category_rules')).limit(1);
    if (saved.length > 0 && saved[0].value) {
      const parsed = JSON.parse(saved[0].value);
      if (Array.isArray(parsed)) return stripDangerousKeys(parsed);
    }
  } catch (e) {
    console.error('Error loading learned category rules from DB', e);
  }

  // Persistent disk backup fallback (only when SQLite has no stored rules row)
  const rulesBackupPath = getRulesBackupPath();
  try {
    if (fs.existsSync(rulesBackupPath)) {
      const raw = await fs.promises.readFile(rulesBackupPath, 'utf-8');
      const rules = stripDangerousKeys(JSON.parse(raw));
      if (Array.isArray(rules) && rules.length > 0) {
        const serialized = JSON.stringify(rules);
        await db.insert(appSettings).values({
          key: 'finance_learned_category_rules',
          value: serialized,
        }).onConflictDoUpdate({
          target: appSettings.key,
          set: { value: serialized },
        });
        return rules;
      }
    }
  } catch (e) {
    console.error('Error loading learned category rules from backup file', e);
  }
  return [];
}

async function saveLearnedCategoryRules(rules: LearnedCategoryRule[]) {
  return withLearnedRulesLock(async () => {
    const sanitized = stripDangerousKeys(rules);
    const serializedDb = JSON.stringify(sanitized);
    const serializedDisk = JSON.stringify(sanitized, null, 2);
    const rulesBackupPath = getRulesBackupPath();
    try {
      await db.insert(appSettings).values({
        key: 'finance_learned_category_rules',
        value: serializedDb,
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: serializedDb },
      });
    } catch (e) {
      console.error('Error saving learned category rules to DB', e);
    }
  });
}

async function getCategoryOverrides(): Promise<Record<string, string>> {
  try {
    const saved = await db.select().from(appSettings).where(eq(appSettings.key, 'finance_transaction_category_overrides')).limit(1);
    if (saved.length > 0 && saved[0].value) {
      const parsed = JSON.parse(saved[0].value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return stripDangerousKeys(parsed);
      }
    }
  } catch (e) {
    console.error('Error loading category overrides from DB', e);
  }

  // One-time read-only migration fallback to legacy disk JSON only when SQLite does not yet have an overrides row
  const overridesBackupPath = getOverridesBackupPath();
  try {
    if (fs.existsSync(overridesBackupPath)) {
      const raw = await fs.promises.readFile(overridesBackupPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const sanitized = stripDangerousKeys(parsed) as Record<string, string>;
        const serialized = JSON.stringify(sanitized);
        await db.insert(appSettings).values({
          key: 'finance_transaction_category_overrides',
          value: serialized,
        }).onConflictDoUpdate({
          target: appSettings.key,
          set: { value: serialized },
        });
        return sanitized;
      }
    }
  } catch (e) {
    console.error('Error loading category overrides from backup file', e);
  }
  return {};
}

async function saveCategoryOverrideToDisk(txId: string, category: string) {
  return withCategoryOverrideLock(async () => {
    try {
      if (
        typeof txId !== 'string' ||
        !txId ||
        txId.length > 200 ||
        txId === '__proto__' ||
        txId === 'constructor' ||
        txId === 'prototype'
      ) {
        return;
      }
      const current = await getCategoryOverrides();
      current[txId] = category;
      const serializedDb = JSON.stringify(current);

      await db.insert(appSettings).values({
        key: 'finance_transaction_category_overrides',
        value: serializedDb,
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: serializedDb },
      });
    } catch (e) {
      console.error('Error saving category override', e);
    }
  });
}

async function saveBulkCategoryOverridesToDisk(overridesMap: Record<string, string>) {
  return withCategoryOverrideLock(async () => {
    try {
      const current = await getCategoryOverrides();
      const sanitized = stripDangerousKeys(overridesMap || {});
      for (const [k, v] of Object.entries(sanitized)) {
        if (typeof v === 'string' && v.trim() && k.length > 0 && k.length <= 200) {
          current[k] = v.trim().slice(0, 80);
        }
      }
      const serializedDb = JSON.stringify(current);

      await db.insert(appSettings).values({
        key: 'finance_transaction_category_overrides',
        value: serializedDb,
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: serializedDb },
      });
    } catch (e) {
      console.error('Error saving bulk category overrides', e);
    }
  });
}

// Dynamic Sub-Department / Modifier patterns for multi-channel merchants (e.g. Costco Gas, Kroger Fuel, Safeway Gas, Uber Eats, Target Pharmacy)
const DYNAMIC_DEPARTMENT_MODIFIERS = [
  { type: 'fuel', regex: /\b(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station|service station)\b/i, suffix: 'gas' },
  { type: 'delivery', regex: /\b(?:eats|food delivery|dashpass)\b/i, suffix: 'eats' },
  { type: 'pharmacy', regex: /\b(?:pharmacy|rx\b|minuteclinic|optometry|optical|care clinic)\b/i, suffix: 'pharmacy' },
  { type: 'carwash', regex: /\b(?:car wash|carwash|oil change|lube)\b/i, suffix: 'car wash' },
];

function extractMerchantKeyword(description: string): string {
  if (!description) return '';
  const lower = description.toLowerCase();

  // Detect dynamic department / sub-entity modifier (skip fuel modifier on utility gas bills)
  const isUtilityGasDesc = /(?:gas\s*bill|natural\s*gas|socal\s*gas|pg&e|pge\b|con\s*edison)/i.test(lower);
  let detectedModifier: string | null = null;
  for (const mod of DYNAMIC_DEPARTMENT_MODIFIERS) {
    if (mod.type === 'fuel' && isUtilityGasDesc) continue;
    if (mod.regex.test(lower)) {
      detectedModifier = mod.suffix;
      break;
    }
  }

  // Strip parenthetical memo notes and POS noise to isolate merchant / P2P counterparty
  let clean = description
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(SQ \*|TST\*|SP \*|PY \*|PAYPAL \*|INC|LLC|CORP|CO|STORE|POS|DEBIT|CREDIT|PURCHASE|CHECK|WITHDRAWAL|CARD)/gi, ' ')
    .replace(/[#\d\-]+/g, ' ')
    .trim();

  // If this is a P2P or transfer description (Zelle, Venmo, Cash App, ACH, Wire, Online Payment),
  // include up to 4 words so the recipient's name is preserved (e.g. "zelle to sarah" vs "zelle to landlord")
  const isP2POrTransfer = /\b(?:zelle|venmo|cash app|paypal|ach|wire|transfer to|payment to|online payment)\b/i.test(clean);
  const wordSliceCount = isP2POrTransfer ? 4 : 2;

  // If a modifier was detected, remove modifier words from candidate brand name
  let baseCandidate = clean;
  if (detectedModifier) {
    baseCandidate = baseCandidate.replace(/\b(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station|service station|eats|food delivery|dashpass|pharmacy|rx|minuteclinic|optometry|optical|care clinic|car wash|carwash|oil change|lube)\b/gi, ' ');
  }

  baseCandidate = baseCandidate.replace(/\s+/g, ' ').trim();
  const baseWords = baseCandidate.split(/\s+/).filter(Boolean).slice(0, wordSliceCount).join(' ').trim().toLowerCase();

  if (baseWords.length >= 2) {
    if (detectedModifier) {
      return `${baseWords} ${detectedModifier}`;
    }
    return baseWords;
  }

  const fallback = clean.split(/\s+/).filter(Boolean).slice(0, wordSliceCount).join(' ').trim().toLowerCase();
  if (detectedModifier && !fallback.includes(detectedModifier)) {
    return `${fallback} ${detectedModifier}`.trim();
  }
  return fallback.length >= 2 ? fallback : description.trim().toLowerCase();
}

function matchesMerchantKeyword(description: string, keyword: string): boolean {
  const desc = (description || '').toLowerCase();
  const kw = (keyword || '').toLowerCase().trim();
  if (!desc || !kw) return false;

  // Check which department modifiers exist on transaction description
  const isUtilityGasDesc = /(?:gas\s*bill|natural\s*gas|socal\s*gas|pg&e|pge\b|con\s*edison)/i.test(desc);
  const isGasDesc =
    !isUtilityGasDesc &&
    /\b(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station|service station)\b/i.test(desc);
  const isEatsDesc = /(?:eats|food delivery)/i.test(desc);
  const isPharmDesc = /(?:pharmacy|rx\b|minuteclinic|optical|optometry)/i.test(desc);
  const isCarwashDesc = /(?:car wash|carwash|oil change|lube)/i.test(desc);

  // Check which department modifier is targeted by the rule keyword
  const kwHasGas =
    !/(?:gas\s*bill|natural\s*gas|socal\s*gas|pg&e)/i.test(kw) &&
    /\b(?:gas|gasoline|fuel|pump|petrol|diesel)\b/i.test(kw);
  const kwHasEats = /(?:eats)/i.test(kw);
  const kwHasPharm = /(?:pharmacy|rx\b|minuteclinic|optical|optometry)/i.test(kw);
  const kwHasCarwash = /(?:car wash|carwash|oil change|lube)/i.test(kw);

  // 1. If rule keyword specifically targets a sub-department:
  if (kwHasGas) {
    const baseKw = kw.replace(/\b(?:gas|gasoline|fuel|pump|petrol|diesel)\b/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isGasDesc;
  }
  if (kwHasEats) {
    const baseKw = kw.replace(/(?:eats)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isEatsDesc;
  }
  if (kwHasPharm) {
    const baseKw = kw.replace(/(?:pharmacy|rx\b|minuteclinic|optical|optometry)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isPharmDesc;
  }
  if (kwHasCarwash) {
    const baseKw = kw.replace(/(?:car wash|carwash|oil change|lube)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isCarwashDesc;
  }

  // 2. If rule keyword is a base merchant WITHOUT a sub-department modifier:
  // (e.g. 'costco', 'kroger', 'safeway', 'sams club', 'walmart', 'uber', 'target', 'cvs')
  // Dynamic rule: A base merchant rule MUST NOT match transactions that belong to a distinct specialized sub-department!
  if (desc.includes(kw)) {
    // If the transaction has a fuel modifier, do NOT match the general store rule
    if (isGasDesc) return false;
    // If the transaction has an 'eats' modifier, do NOT match the general rideshare rule
    if (isEatsDesc) return false;
    // If the transaction has pharmacy modifier, do NOT match general retail rule if base is big-box
    if (isPharmDesc && /(?:target|walmart|kroger|costco|safeway)/i.test(kw)) return false;
    return true;
  }

  return false;
}

function normalizeCategory(cat: string | null | undefined): string {
  if (!cat) return 'Needs Review';
  const c = cat.trim().toLowerCase();
  if (c === 'needs review' || c === 'needs_review' || c === 'needs tag' || c === 'unsure' || c === 'pending tag' || c === 'uncategorized' || c === '') return 'Needs Review';
  if (
    c === 'rental property expenses' ||
    c === 'rental property expense' ||
    c === 'rental expenses' ||
    c === 'rental expense' ||
    c === 'rental property' ||
    c === 'rental repairs' ||
    c === 'rental repair' ||
    c === 'rental maintenance' ||
    c === 'rental property maintenance' ||
    c === 'rental unit expense' ||
    c === 'schedule e expense'
  ) return 'Rental Property Expenses';
  if (c === 'groceries' || c === 'grocery' || c === 'supermarket') return 'Groceries';
  if (c === 'restaurants' || c === 'restaurant' || c === 'resturants' || c === 'dining' || c === 'food' || c === 'food & drink' || c === 'cafe' || c === 'coffee') return 'Dining';
  if (c === 'rent' || c === 'housing' || c === 'mortgage' || c === 'apartment' || c === 'landlord' || c === 'property management' || c === 'lease') return 'Rent';
  if (c === 'subscriptions' || c === 'subscription' || c === 'recurring') return 'Subscriptions';
  if (c === 'utilities' || c === 'utility' || c === 'bills' || c === 'bill' || c === 'pge' || c === 'pg&e' || c === 'electric' || c === 'electricity' || c === 'gas bill' || c === 'water bill') return 'Utilities';
  if (c === 'entertainment' || c === 'movies' || c === 'gaming' || c === 'recreation') return 'Entertainment';
  if (c === 'car' || c === 'transport' || c === 'auto' || c === 'gas' || c === 'automotive' || c === 'fuel' || c === 'transit' || c === 'parking' || c === 'transportation') return 'Transportation';
  if (c === 'travel' || c === 'flights' || c === 'flight' || c === 'hotel' || c === 'vacation' || c === 'lodging' || c === 'airline') return 'Travel';
  if (c === 'shopping' || c === 'general shopping' || c === 'retail' || c === 'clothing' || c === 'merchandise' || c === 'electronics') return 'Shopping';
  if (
    c === 'health / beauty' ||
    c === 'health & beauty' ||
    c === 'health/beauty' ||
    c === 'health' ||
    c === 'beauty' ||
    c === 'fitness' ||
    c === 'medical' ||
    c === 'pharmacy' ||
    c === 'wellness' ||
    c === 'salon' ||
    c === 'spa' ||
    c === 'haircut' ||
    c === 'barber' ||
    c === 'skincare' ||
    c === 'cosmetics'
  ) return 'Health / Beauty';
  if (
    c === 'taxes' ||
    c === 'tax' ||
    c === 'property tax' ||
    c === 'property taxes' ||
    c === 'income tax' ||
    c === 'income taxes' ||
    c === 'irs' ||
    c === 'state tax' ||
    c === 'federal tax' ||
    c === 'ftb' ||
    c === 'franchise tax' ||
    c === 'county tax' ||
    c === 'tax payment' ||
    c === 'tax prep' ||
    c === 'turbotax' ||
    c === 'h&r block' ||
    c === 'estimated tax' ||
    c === 'tax return'
  ) return 'Taxes';
  if (
    c === 'charity' ||
    c === 'donation' ||
    c === 'donations' ||
    c === 'nonprofit' ||
    c === 'non-profit' ||
    c === 'zakat' ||
    c === 'sadaqah' ||
    c === 'giving' ||
    c === 'philanthropy' ||
    c === 'tithe'
  ) return 'Charity';
  if (c === 'investment' || c === 'investments' || c === 'capital investment' || c === 'home purchase' || c === 'real estate purchase') return 'Investment';
  if (c === 'transfers' || c === 'transfer' || c === 'zelle' || c === 'venmo' || c === 'p2p') return 'Transfers';
  if (c === 'income' || c === 'payroll' || c === 'salary' || c === 'paycheck' || c === 'dividend' || c === 'dividends' || c === 'interest') return 'Income';
  if (c === 'other' || c === 'cpa' || c === 'accounting' || c === 'legal' || c === 'consulting' || c === 'misc' || c === 'miscellaneous') return 'Other';
  // Preserve custom category tag specified by user
  return cat.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function categorizeTransactionWithRules(description: string, learnedRules: LearnedCategoryRule[] = [], amount?: number): string {
  const desc = (description || '').toLowerCase();

  // Priority 0a: Real-estate / home purchases, escrow/title closings, and large capital wires -> Investment (never consumer spending)
  if (isRealEstatePurchaseOrEscrowTransfer({ description, amount })) {
    return 'Investment';
  }

  // Priority 0b: Hard Safeguard — Credit card bill payments, self-Zelles, investment transfers, and bank-to-bank transfers
  // Always classify as 'Transfers' before learned rules or merchant heuristics so they are never double-counted as spending or income
  if (
    isCreditCardPaymentTransaction({ description }) ||
    isSelfTransferOrSelfZelle({ description }) ||
    isInvestmentTransferOrTrade({ description }) ||
    /\b(?:internal\s+transfer|online\s+transfer|external\s+transfer|ext\s+transfer|bank\s+to\s+bank|acct\s+xfer|xfer\s+to|xfer\s+from|transfer\s+to|transfer\s+from|tfr\s+to|tfr\s+from|account\s+transfer|funds\s+transfer|savings\s+transfer|checking\s+transfer)\b/i.test(
      desc
    )
  ) {
    return 'Transfers';
  }

  // Priority 1: Check user-learned rules first (sort by keyword length descending so more specific patterns like "kroger fuel" or "costco gas" take precedence over base "kroger" or "costco")
  const sortedRules = [...learnedRules].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
  for (const rule of sortedRules) {
    if (rule.keyword && matchesMerchantKeyword(desc, rule.keyword)) {
      return normalizeCategory(rule.category);
    }
  }

  // Priority 2: Built-in heuristics for categories
  // Income / Dividends / Payroll
  if (/(payroll|salary|direct dep|paycheck|dividend|yield distribution|interest paid)/i.test(desc)) return 'Income';

  // Taxes (Federal, State, Property, Tax preparation)
  if (/(?:irs\b|internal revenue|state tax|ftb\b|franchise tax|property tax|county tax|tax payment|estimated tax|turbotax|h&r block|tax collector)/i.test(desc)) {
    return 'Taxes';
  }

  // Charity & Donations
  if (/(?:charity|donation|nonprofit|non-profit|zakat|sadaqah|red cross|united way|gofundme|islamic relief|masjid|mosque|church|synagogue|habitat for humanity|st jude|unicef|feeding america|salvation army|goodwill donation)/i.test(desc)) {
    return 'Charity';
  }

  // Rental Property Expenses (Specific to rental unit maintenance/repairs/Schedule E)
  if (/(rental property|rental expense|rental repair|rental maint|schedule e|tenant turnover|hvac rental|plumbing repair rental)/.test(desc)) return 'Rental Property Expenses';

  // Utilities gas/electric/water bills (evaluated BEFORE retail fuel so "PG&E Gas Bill" / "SoCalGas" are never misclassified as Transportation)
  if (/(?:gas\s*bill|natural\s*gas|socal\s*gas|atmos\s*energy|national\s*grid|nicor\s*gas|spire\s*gas|pge\b|pg&e|con\s*edison|electric\s*(?:bill|co|company|utility)|power\s*(?:bill|co|company|utility)|water\s*(?:bill|utility|district)|sewer\s*bill|utility\s*bill)/i.test(desc)) {
    return 'Utilities';
  }

  // DYNAMIC RETAIL FUEL & GAS STATION RULE (Applies to ALL stores with gas pumps: Costco, Sam's Club, Kroger, Safeway, Walmart, HEB, Meijer, BJ's, Giant, Fry's, Fred Meyer, Wawa, Buc-ee's, Circle K, 7-Eleven, etc.)
  // Evaluated BEFORE Groceries & Shopping so fuel at any retail chain is dynamically classified as Transportation!
  if (/\b(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station|service station|oil co|fuel stop|truck stop)\b/i.test(desc) ||
      /(?:shell|chevron|exxon|\bmobil\b|bp\b|speedway|valero|arco|sunoco|texaco|citgo|marathon|circle k|quiktrip|\bqt\b|wawa|sheetz|casey's|cumberland farms|buc-ee|murphy usa|pilot flying)/i.test(desc)) {
    return 'Transportation';
  }

  // DYNAMIC FOOD DELIVERY & DINING RULE (Evaluated BEFORE rideshare Transportation)
  if (/(?:uber\s*eats|doordash|grubhub|postmates|seamless|caviar|instacart\s*eats)/i.test(desc)) {
    return 'Dining';
  }

  // DYNAMIC PHARMACY & CLINIC RULE (Evaluated BEFORE general retail Shopping/Groceries)
  if (/(?:pharmacy|rx\b|minuteclinic|optometry|optical)\b/i.test(desc) && /(?:cvs|walgreens|rite aid|target|kroger|walmart|costco|safeway)/i.test(desc)) {
    return 'Health / Beauty';
  }

  // Groceries (Supermarkets and warehouse stores without gas)
  if (/(kroger|publix|safeway|whole foods|trader joe|grocery|heb|h-e-b|walmart|target grocery|costco|sams club|sam's club|bjs wholesale|bj's|market|supermarket|aldi|food lion|instacart|sprouts|wegmans|meijer|giant|stop & shop|fry's|fred meyer)/i.test(desc)) return 'Groceries';

  // Dining
  if (/(restaurant|cafe|coffee|starbucks|mcdonald|doordash|uber eat|dining|burger|pizza|chipotle|dunkin|subway|taco bell|panera|grubhub|sweetgreen|shake shack|in-n-out|philz|blue bottle|peet|nobu|sushi|bakery|bar & grill|bistro)/.test(desc)) return 'Dining';

  // Rent (Personal housing, landlord, apartment, lease, property management portals)
  if (/(rent\b|apartment|lease|housing|hoa fee|landlord|property management|appfolio|buildium|yardi|rentpayment|turbo tenant|bilt)/.test(desc)) return 'Rent';

  // Subscriptions
  if (/(netflix|spotify|hbo|hulu|disney|apple\.com\/bill|youtube premium|prime video|paramount|peacock|nyt|chatgpt|openai|icloud|dropbox|github|adobe|microsoft|patreon|audible|gym membership|membership)/.test(desc)) return 'Subscriptions';

  // Utilities
  if (/(electric|power|pge|pg&e|utility|utilities|water|gas bill|con edison|sewer|trash|verizon|at&t|att|t-mobile|tmobile|comcast|xfinity|wifi|internet)/.test(desc)) return 'Utilities';

  // Entertainment
  if (/(amc|regal|cinema|theatre|theater|ticketmaster|concert|eventbrite|bowling|golf|steam|playstation|nintendo|xbox|museum|zoo|aquarium|festival|arcade)/.test(desc)) return 'Entertainment';

  // Transportation
  if (/(uber\b|lyft\b|\bgas\b|shell|chevron|exxon|\bmobil\b|bp\b|speedway|valero|arco|parking|toll|ezpass|dmv|auto repair|oil change|jiffy lube|tesla supercharg|car wash|toyota|honda|ford|mechanic)/.test(desc)) return 'Transportation';

  // Travel (word-bounded so substrings like 'avis' in Davis/Travis or 'delta'/'southwest' in title/utility companies never false-match)
  if (/\b(?:airline|air\s+lines|delta\s+air|united\s+airlines|american\s+airlines|southwest\s+air|jetblue|alaska\s+air|spirit\s+air|frontier\s+air|hotel|marriott|hilton|hyatt|airbnb|vrbo|expedia|booking\.com|kayak|hertz|avis|enterprise\s+rent|car\s+rental|resort|flight)\b/i.test(desc)) return 'Travel';

  // Shopping
  if (/(amazon|amzn|best buy|apple store|target|walmart\.com|shopping|mall|clothing|nordstrom|nike|adidas|gap|zara|home depot|lowes|ikea|ebay|etsy)/.test(desc)) return 'Shopping';

  // Health / Beauty
  if (/(pharmacy|cvs|walgreens|rite aid|doctor|dental|dentist|optometry|eyecare|clinic|hospital|urgent care|labcorp|quest diag|health|fitness|gym|equinox|planet fitness|orangetheory|salon|spa|sephora|ulta|haircut|barber|barbershop|cosmetics|skincare|beauty)/.test(desc)) return 'Health / Beauty';

  // Non-recurring costs: CPA, Accounting, Legal, Advisory (Valid 'Other' category)
  if (/(cpa\b|accounting|accountant|legal fee|attorney|lawyer|notary|consulting fee|advisory fee)/i.test(desc)) {
    return 'Other';
  }

  // Transfers - require manual tagging ('Needs Review') unless matched by learned rule above
  if (/(zelle|venmo|cash app|p2p transfer|wire transfer|ach transfer)/.test(desc)) return 'Needs Review';

  // Unsure transactions default to 'Needs Review' (never blindly dumped into 'Other')
  return 'Needs Review';
}

async function updateTransactionsCategoryInChunks(
  ids: string[],
  category: string,
  chunkSize = 400
): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction(async (txDb) => {
    for (let i = 0; i < ids.length; i += chunkSize) {
      const batch = ids.slice(i, i + chunkSize);
      await txDb.update(transactions).set({ category }).where(inArray(transactions.id, batch));
    }
  });
}

// --- 2.1. Smart Categorization & Rules Endpoints ---

app.patch('/api/transactions/:id/category', validateBody(categoryUpdateSchema), async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const { category, keywordOverride, isUndo } = req.body || {};

    if (!id || id.length > 200) {
      return res.status(400).json({ error: 'Valid transaction ID is required' });
    }
    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ error: 'Category string is required' });
    }

    const target = await db.select().from(transactions).where(eq(transactions.id, id)).limit(1);
    if (target.length === 0) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    const tx = target[0];
    const newCategory = normalizeCategory(category.trim());

    // Update target transaction & persist override atomically in SQLite
    await db.update(transactions).set({ category: newCategory }).where(eq(transactions.id, id));
    await saveCategoryOverrideToDisk(id, newCategory);

    // Extract keyword & update learned rule (never persist 'Needs Review' as a learned category rule)
    const rawKeyword =
      typeof keywordOverride === 'string' && keywordOverride.trim()
        ? keywordOverride
        : extractMerchantKeyword(tx.description);
    const keyword = rawKeyword.toLowerCase().trim().slice(0, 120);
    let updatedMatchingCount = 1;

    if (keyword && keyword.length >= 2) {
      const existingRules = await getLearnedCategoryRules();
      const existingIndex = existingRules.findIndex((r) => r.keyword === keyword);

      if (newCategory === 'Needs Review') {
        if (isUndo && existingIndex >= 0) {
          existingRules.splice(existingIndex, 1);
          await saveLearnedCategoryRules(existingRules);
        }
      } else {
        const newRule: LearnedCategoryRule = {
          id: `rule_${Date.now()}`,
          keyword,
          category: newCategory,
          learnedAt: Date.now(),
        };

        if (existingIndex >= 0) {
          existingRules[existingIndex] = newRule;
        } else {
          existingRules.unshift(newRule);
        }

        await saveLearnedCategoryRules(existingRules);

        // Bulk re-categorize matching past transactions that do NOT have an explicit individual override
        const existingOverrides = await getCategoryOverrides();
        const allTxs = await db.select().from(transactions);
        const matchingIds: string[] = [];
        for (const item of allTxs) {
          if (item.id !== id && !existingOverrides[item.id] && matchesMerchantKeyword(item.description, keyword)) {
            matchingIds.push(item.id);
          }
        }

        if (matchingIds.length > 0) {
          await updateTransactionsCategoryInChunks(matchingIds, newCategory, 400);
          updatedMatchingCount += matchingIds.length;
        }
      }
    }

    res.json({
      success: true,
      id,
      category: newCategory,
      keyword,
      updatedMatchingCount,
      message:
        newCategory === 'Needs Review'
          ? `Reverted transaction category to 'Needs Review'.`
          : `Updated category to '${newCategory}' and learned rule for "${keyword}" (Applied to ${updatedMatchingCount} matching transaction${updatedMatchingCount > 1 ? 's' : ''}).`,
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to update transaction category') });
  }
});

app.post('/api/transactions/bulk-category', validateBody(bulkCategorySchema), async (req, res) => {
  try {
    const { ids, category, applyToAllMatchingMerchants = true } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0 || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ error: 'ids array and category string are required' });
    }

    const validIds = Array.from(
      new Set(
        ids
          .filter((x: unknown): x is string => typeof x === 'string')
          .map((x) => x.trim())
          .filter((x) => x.length > 0 && x.length <= 200)
      )
    );
    if (validIds.length === 0) {
      return res.status(400).json({ error: 'At least one valid transaction ID is required' });
    }

    const newCategory = normalizeCategory(category.trim());
    const allTxs = await db.select().from(transactions);
    const txById = new Map(allTxs.map((t) => [t.id, t]));
    const existingRules = await getLearnedCategoryRules();
    const existingOverrides = await getCategoryOverrides();
    const updatedTxIds = new Set<string>();
    const learnedKeywords: string[] = [];
    const learnedKeywordSet = new Set<string>();

    await db.transaction(async (txDb) => {
      for (const id of validIds) {
        const target = txById.get(id);
        if (!target) continue;

        if (!updatedTxIds.has(id)) {
          await txDb.update(transactions).set({ category: newCategory }).where(eq(transactions.id, id));
          updatedTxIds.add(id);
        }

        // Never persist 'Needs Review' as a learned category rule
        if (applyToAllMatchingMerchants && newCategory !== 'Needs Review') {
          const keyword = extractMerchantKeyword(target.description).toLowerCase().trim().slice(0, 120);
          if (keyword && keyword.length >= 2 && !learnedKeywordSet.has(keyword)) {
            learnedKeywordSet.add(keyword);
            learnedKeywords.push(keyword);
            const existingIndex = existingRules.findIndex((r) => r.keyword === keyword);
            const newRule: LearnedCategoryRule = {
              id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              keyword,
              category: newCategory,
              learnedAt: Date.now(),
            };
            if (existingIndex >= 0) {
              existingRules[existingIndex] = newRule;
            } else {
              existingRules.unshift(newRule);
            }

            // Find and update past transactions with this keyword that do not have an explicit manual override
            for (const item of allTxs) {
              if (!existingOverrides[item.id] && matchesMerchantKeyword(item.description, keyword)) {
                if (!updatedTxIds.has(item.id)) {
                  await txDb.update(transactions).set({ category: newCategory }).where(eq(transactions.id, item.id));
                  updatedTxIds.add(item.id);
                }
              }
            }
          }
        }
      }
    });

    if (learnedKeywords.length > 0) {
      await saveLearnedCategoryRules(existingRules);
    }

    const bulkOverridesMap: Record<string, string> = {};
    updatedTxIds.forEach((uId) => { bulkOverridesMap[uId] = newCategory; });
    if (Object.keys(bulkOverridesMap).length > 0) {
      await saveBulkCategoryOverridesToDisk(bulkOverridesMap);
    }

    res.json({
      success: true,
      updatedCount: updatedTxIds.size,
      category: newCategory,
      learnedKeywords,
      message: `Tagged ${updatedTxIds.size} transaction${updatedTxIds.size > 1 ? 's' : ''} as '${newCategory}' and learned rules for ${learnedKeywords.join(', ') || 'selected items'}.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to bulk update transaction categories') });
  }
});

app.post('/api/categories/rules/sync', async (req, res) => {
  try {
    const cleanBody = stripDangerousKeys(req.body || {});
    const { rules, overrides } = cleanBody;
    let hasChanges = false;

    if (Array.isArray(rules) && rules.length > 0) {
      const existingRules = await getLearnedCategoryRules();
      const existingKwMap = new Map(existingRules.map((r) => [r.keyword.toLowerCase().trim(), r.category]));
      const mergedMap = new Map<string, LearnedCategoryRule>();
      for (const r of existingRules) {
        if (r && typeof r.keyword === 'string' && typeof r.category === 'string') {
          const kw = r.keyword.toLowerCase().trim().slice(0, 120);
          const cat = normalizeCategory(r.category.trim());
          if (kw.length >= 2 && cat !== 'Needs Review') {
            mergedMap.set(kw, {
              id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 100) : `rule_${Date.now()}`,
              keyword: kw,
              category: cat,
              learnedAt: typeof r.learnedAt === 'number' && Number.isFinite(r.learnedAt) ? r.learnedAt : Date.now(),
            });
          }
        }
      }
      for (const r of rules) {
        if (r && typeof r === 'object' && typeof r.keyword === 'string' && typeof r.category === 'string') {
          const kw = r.keyword.toLowerCase().trim().slice(0, 120);
          const cat = normalizeCategory(r.category.trim());
          if (kw.length < 2 || cat === 'Needs Review') continue;
          if (existingKwMap.get(kw) !== cat) {
            hasChanges = true;
          }
          mergedMap.set(kw, {
            id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 100) : `rule_${Date.now()}`,
            keyword: kw,
            category: cat,
            learnedAt: typeof r.learnedAt === 'number' && Number.isFinite(r.learnedAt) ? r.learnedAt : Date.now(),
          });
        }
      }
      if (hasChanges) {
        const mergedRules = Array.from(mergedMap.values());
        await saveLearnedCategoryRules(mergedRules);
      }
    }

    if (overrides && typeof overrides === 'object' && !Array.isArray(overrides)) {
      const sanitizedOverrides: Record<string, string> = {};
      for (const [k, v] of Object.entries(stripDangerousKeys(overrides))) {
        if (typeof v === 'string' && v.trim() && k.length > 0 && k.length <= 200) {
          sanitizedOverrides[k] = normalizeCategory(v.trim().slice(0, 80));
        }
      }
      if (Object.keys(sanitizedOverrides).length > 0) {
        const existingOverrides = await getCategoryOverrides();
        const hasNewOverride = Object.entries(sanitizedOverrides).some(([k, v]) => existingOverrides[k] !== v);
        if (hasNewOverride) {
          await saveBulkCategoryOverridesToDisk(sanitizedOverrides);
          hasChanges = true;
        }
      }
    }

    if (hasChanges) {
      await applyStoredRulesAndOverridesToDatabase();
    }

    const currentRules = await getLearnedCategoryRules();
    const currentOverrides = await getCategoryOverrides();
    res.json({ success: true, rules: currentRules, overrides: currentOverrides, hasChanges });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to sync category rules') });
  }
});

app.get('/api/categories/rules', async (req, res) => {
  try {
    const rules = await getLearnedCategoryRules();
    if (req.query.includeCounts !== 'true') {
      return res.json(rules);
    }
    const allTxs = await db.select().from(transactions);

    const enrichedRules = rules.map((r) => {
      const matchCount = allTxs.filter((t) => matchesMerchantKeyword(t.description, r.keyword)).length;
      return { ...r, matchCount };
    });

    res.json(enrichedRules);
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load category rules') });
  }
});

app.post('/api/categories/rules', validateBody(categoryRuleCreateSchema), async (req, res) => {
  try {
    const { keyword, category } = req.body || {};
    if (typeof keyword !== 'string' || typeof category !== 'string' || !keyword.trim() || !category.trim()) {
      return res.status(400).json({ error: 'Keyword and category strings are required' });
    }

    const cleanKw = keyword.trim().toLowerCase();
    if (cleanKw.length < 2 || cleanKw.length > 120) {
      return res.status(400).json({ error: 'Keyword must be between 2 and 120 characters' });
    }

    const cleanCat = normalizeCategory(category.trim());
    if (cleanCat === 'Needs Review') {
      return res.status(400).json({ error: "Cannot create a learned rule for 'Needs Review'" });
    }

    const rules = await getLearnedCategoryRules();
    const existingIndex = rules.findIndex((r) => r.keyword === cleanKw);

    const newRule: LearnedCategoryRule = {
      id: `rule_${Date.now()}`,
      keyword: cleanKw,
      category: cleanCat,
      learnedAt: Date.now(),
    };

    if (existingIndex >= 0) {
      rules[existingIndex] = newRule;
    } else {
      rules.unshift(newRule);
    }

    await saveLearnedCategoryRules(rules);

    const existingOverrides = await getCategoryOverrides();
    const allTxs = await db.select().from(transactions);
    const matchingIds = allTxs
      .filter((tx) => !existingOverrides[tx.id] && matchesMerchantKeyword(tx.description, cleanKw))
      .map((tx) => tx.id);
    const appliedCount = matchingIds.length;
    if (appliedCount > 0) {
      await updateTransactionsCategoryInChunks(matchingIds, cleanCat, 400);
    }

    res.json({
      success: true,
      rule: newRule,
      appliedCount,
      message: `Learned rule "${cleanKw}" → "${cleanCat}" applied to ${appliedCount} transactions.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to save category rule') });
  }
});

app.delete('/api/categories/rules/:keyword', async (req, res) => {
  try {
    const cleanKw = String(req.params.keyword || '').trim().toLowerCase();
    if (!cleanKw) {
      return res.status(400).json({ error: 'Rule keyword is required' });
    }

    let rules = await getLearnedCategoryRules();
    rules = rules.filter((r) => r.keyword !== cleanKw);
    await saveLearnedCategoryRules(rules);

    res.json({ success: true, message: `Deleted learned rule for "${cleanKw}".` });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to delete category rule') });
  }
});

app.post('/api/categories/apply-rules', async (req, res) => {
  try {
    const rules = await getLearnedCategoryRules();
    const overrides = await getCategoryOverrides();
    const allTxs = await db.select().from(transactions);
    let updatedCount = 0;

    await db.transaction(async (txDb) => {
      for (const tx of allTxs) {
        if (overrides[tx.id]) {
          const overrideCat = normalizeCategory(overrides[tx.id]);
          if (tx.category !== overrideCat) {
            await txDb.update(transactions).set({ category: overrideCat }).where(eq(transactions.id, tx.id));
            updatedCount++;
          }
          continue;
        }
        const newCat = categorizeTransactionWithRules(tx.description, rules, tx.amount);
        // Do not overwrite an already-assigned specific category with 'Needs Review' (except fixing false Travel matches)
        if (newCat === 'Needs Review' && tx.category && tx.category !== 'Needs Review' && tx.category !== 'Transfers' && tx.category !== 'Travel') {
          continue;
        }
        if (newCat !== tx.category) {
          await txDb.update(transactions).set({ category: newCat }).where(eq(transactions.id, tx.id));
          updatedCount++;
        }
      }
    });

    res.json({
      success: true,
      updatedCount,
      totalTransactions: allTxs.length,
      message: `Smart Categorization re-evaluated ${allTxs.length} transactions and updated ${updatedCount} items.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to apply category rules') });
  }
});

let runtimeSimpleFinAccessUrl: string | null = null;

async function markSimpleFinInvalid() {
  try {
    await db.insert(appSettings).values({
      key: 'simplefin_invalid_status',
      value: 'true',
    }).onConflictDoUpdate({
      target: appSettings.key,
      set: { value: 'true' }
    });
    await db.delete(appSettings).where(eq(appSettings.key, 'simplefin_access_url'));
  } catch (err) {
    console.warn('Failed to update simplefin_invalid_status in db:', err);
  }
  runtimeSimpleFinAccessUrl = null;
  delete process.env.SIMPLEFIN_ACCESS_URL;
  delete process.env.SIMPLEFIN_SETUP_TOKEN;
}

async function getStoredSimpleFinAccessUrl(): Promise<string | null> {
  // If flagged as invalid/expired, do not use
  try {
    const invalidCheck = await db.select().from(appSettings).where(eq(appSettings.key, 'simplefin_invalid_status')).limit(1);
    if (invalidCheck.length > 0 && invalidCheck[0].value === 'true') {
      runtimeSimpleFinAccessUrl = null;
      return null;
    }
  } catch {}

  if (runtimeSimpleFinAccessUrl && runtimeSimpleFinAccessUrl.startsWith('http')) {
    return runtimeSimpleFinAccessUrl;
  }

  // 1. Direct environment variable
  const envUrl = process.env.SIMPLEFIN_ACCESS_URL?.trim();
  if (envUrl && envUrl.length > 0 && !envUrl.includes('your_simplefin_access_url')) {
    runtimeSimpleFinAccessUrl = envUrl;
    return envUrl;
  }

  // 2. Setup Token from environment (base64 claim URL)
  const envToken = process.env.SIMPLEFIN_SETUP_TOKEN?.trim();
  if (envToken && envToken.length > 0 && !envToken.includes('your_simplefin_setup_token')) {
    try {
      const claimed = await claimSimpleFinSetupToken(envToken);
      if (claimed) {
        runtimeSimpleFinAccessUrl = claimed;
        try {
          const encrypted = encryptSecretValue(claimed);
          await db
            .insert(appSettings)
            .values({ key: 'simplefin_access_url', value: encrypted })
            .onConflictDoUpdate({ target: appSettings.key, set: { value: encrypted } });
        } catch (persistErr) {
          console.warn('Could not persist claimed SimpleFIN access URL to db:', persistErr);
        }
        delete process.env.SIMPLEFIN_SETUP_TOKEN;
        return claimed;
      }
    } catch (claimErr: any) {
      console.warn('Notice: SIMPLEFIN_SETUP_TOKEN could not be claimed:', claimErr.message);
      await markSimpleFinInvalid();
      return null;
    }
  }

  // 3. Database persistent setting (AES-256-GCM encrypted when DATABASE_ENCRYPTION_KEY is set)
  try {
    const saved = await db.select().from(appSettings).where(eq(appSettings.key, 'simplefin_access_url')).limit(1);
    if (saved.length > 0 && saved[0].value) {
      const { plaintext, needsReencryption } = decryptSecretValue(saved[0].value);
      if (needsReencryption && plaintext.startsWith('https://')) {
        // Transparently migrate legacy plaintext SimpleFIN access URL to encrypted format
        try {
          const encrypted = encryptSecretValue(plaintext);
          await db
            .insert(appSettings)
            .values({ key: 'simplefin_access_url', value: encrypted })
            .onConflictDoUpdate({ target: appSettings.key, set: { value: encrypted } });
        } catch (migrateErr) {
          console.warn('Could not re-encrypt legacy simplefin_access_url:', migrateErr);
        }
      }
      runtimeSimpleFinAccessUrl = plaintext;
      return plaintext;
    }
  } catch (err) {
    console.warn('Error reading simplefin_access_url from db:', err);
  }

  return null;
}

async function claimSimpleFinSetupToken(tokenOrClaimUrl: string): Promise<string> {
  let claimUrl = tokenOrClaimUrl.trim();

  // If base64 encoded string, decode it
  if (!claimUrl.startsWith('http')) {
    try {
      const decoded = Buffer.from(claimUrl, 'base64').toString('utf-8').trim();
      if (decoded.startsWith('http')) {
        claimUrl = decoded;
      }
    } catch {
      throw new Error('Invalid SimpleFIN setup token: Unable to decode base64 string.');
    }
  }

  // Enforce HTTPS, allowlisted *.simplefin.org host, and public-only DNS resolution (SSRF protection)
  const validatedClaim = await assertSafeSimpleFinUrl(claimUrl);

  console.log(`Claiming SimpleFIN access URL from ${validatedClaim.host}...`);
  const claimRes = await fetch(validatedClaim.toString(), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!claimRes.ok) {
    console.warn(`SimpleFIN claim failed with HTTP ${claimRes.status}`);
    throw new Error(`Failed to claim SimpleFIN setup token (HTTP ${claimRes.status}). Make sure the token is unused and valid.`);
  }

  const accessUrl = (await claimRes.text()).trim();
  await assertSafeSimpleFinUrl(accessUrl);
  return accessUrl;
}

interface SimpleFinFetchOptions {
  startDateSec?: number;
  endDateSec?: number;
}

interface SimpleFinFetchResult {
  transactions: any[];
  accounts: any[];
  accountsCount: number;
  errors: string[];
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'string' ? parseFloat(val) : Number(val);
  return Number.isFinite(n) ? n : null;
}

const CASH_SWEEP_SYMBOL_RE = /^(USD|CASH|SPAXX|FDRXX|FZFXX|FCASH|SPRXX|FDLXX|VMFXX|VMMXX|VUSXX|VMRXX|SWVXX|SNVXX|SWGXX|SNSXX|MMF|BDP|QACDS)\*{0,2}$/i;
const CASH_SWEEP_DESC_RE = /\b(money\s*market|cash\s*sweep|cash\s*reserve|settlement\s*fund|core\s*position|fdic\s*insured\s*deposit)\b/i;

function normalizeSimpleFinHolding(accountId: string, raw: any, idx: number, updatedAt: number) {
  if (!raw || typeof raw !== 'object') return null;
  const symbolRaw = typeof raw.symbol === 'string' ? raw.symbol.trim().toUpperCase() : '';
  const symbol = symbolRaw || null;
  const description = String(raw.description || symbol || `Holding ${idx + 1}`).trim();
  const shares = parseOptionalNumber(raw.shares);
  const marketValue = parseOptionalNumber(raw.market_value ?? raw.marketValue);
  if (marketValue === null || marketValue <= 0) return null;

  const rawCostBasis = parseOptionalNumber(raw.cost_basis ?? raw.costBasis);
  const rawPurchasePrice = parseOptionalNumber(raw.purchase_price ?? raw.purchasePrice);
  const positiveCostBasis = rawCostBasis !== null && rawCostBasis > 0 ? rawCostBasis : null;
  const positivePurchasePrice = rawPurchasePrice !== null && rawPurchasePrice > 0 ? rawPurchasePrice : null;

  // Normalize SimpleFIN cost_basis to TOTAL position cost basis.
  // SimpleFIN protocol historically called cost_basis per-share, whereas many MX brokerages
  // (Fidelity, Schwab, Vanguard, E*TRADE, Morgan Stanley, M1) transmit total position cost.
  let totalCostBasis: number | null = null;
  if (positiveCostBasis !== null) {
    if (shares !== null && shares > 0) {
      if (positivePurchasePrice !== null) {
        const diffFromTotal = Math.abs(positiveCostBasis - positivePurchasePrice * shares);
        const diffFromPerShare = Math.abs(positiveCostBasis - positivePurchasePrice);
        if (Math.abs(shares - 1) > 0.05 && diffFromPerShare <= Math.max(0.01, positivePurchasePrice * 0.05) && diffFromPerShare < diffFromTotal) {
          totalCostBasis = positiveCostBasis * shares;
        } else if (diffFromTotal <= Math.max(0.01, positiveCostBasis * 0.05) || diffFromTotal <= diffFromPerShare) {
          totalCostBasis = positiveCostBasis;
        } else {
          const distTotal = Math.abs(Math.log(positiveCostBasis / marketValue));
          const distPerShare = Math.abs(Math.log((positiveCostBasis * shares) / marketValue));
          totalCostBasis = distPerShare + 0.5 < distTotal ? positiveCostBasis * shares : positiveCostBasis;
        }
      } else if (shares >= 5 || shares <= 0.25) {
        // Without purchase_price, MX/SimpleFIN brokerages almost always transmit TOTAL cost_basis.
        // Only treat positiveCostBasis as per-share when raw cost_basis is implausibly far from
        // marketValue AND multiplying by shares lands cleanly inside a realistic basis/value band.
        const rawRatio = positiveCostBasis / marketValue;
        const scaledRatio = (positiveCostBasis * shares) / marketValue;
        const distTotal = Math.abs(Math.log(rawRatio));
        const distPerShare = Math.abs(Math.log(scaledRatio));
        const looksPerShare =
          ((shares >= 5 && rawRatio < 0.08) || (shares <= 0.25 && rawRatio > 4)) &&
          scaledRatio >= 0.3 &&
          scaledRatio <= 2.0 &&
          distPerShare + 1.2 < distTotal;
        totalCostBasis = looksPerShare ? positiveCostBasis * shares : positiveCostBasis;
      } else {
        totalCostBasis = positiveCostBasis;
      }
    } else {
      totalCostBasis = positiveCostBasis;
    }
  } else if (positivePurchasePrice !== null && shares !== null && shares > 0) {
    totalCostBasis = positivePurchasePrice * shares;
  }

  // Cash/money-market sweep positions carry 100% cost basis (no capital gain) when broker omits basis.
  if (totalCostBasis === null && ((symbol && CASH_SWEEP_SYMBOL_RE.test(symbol)) || CASH_SWEEP_DESC_RE.test(description))) {
    totalCostBasis = marketValue;
  }

  const rawHoldingId = raw.id != null && String(raw.id).trim() ? String(raw.id).trim() : `${symbol || 'pos'}_${idx}`;
  return {
    id: `${accountId}_${rawHoldingId}`,
    accountId,
    symbol,
    description,
    shares: shares !== null && shares >= 0 ? shares : null,
    marketValue,
    costBasis: totalCostBasis,
    purchasePrice: positivePurchasePrice,
    currency: typeof raw.currency === 'string' && raw.currency.trim() ? raw.currency.trim().toUpperCase() : 'USD',
    updatedAt,
  };
}

async function fetchFromSimpleFin(
  accessUrl: string,
  options: SimpleFinFetchOptions = {}
): Promise<SimpleFinFetchResult> {
  const baseUrl = accessUrl.replace(/\/+$/, '');
  const targetUrl = await assertSafeSimpleFinUrl(`${baseUrl}/accounts`);

  // SimpleFIN Bridge caps each /accounts request window at 90 days (start-date .. end-date).
  // Regular sync defaults to the past 40 days; historical backfills pass explicit chunk bounds.
  const startDateSec =
    typeof options.startDateSec === 'number' && Number.isFinite(options.startDateSec)
      ? Math.floor(options.startDateSec)
      : Math.floor((Date.now() - 40 * 24 * 60 * 60 * 1000) / 1000);
  targetUrl.searchParams.set('start-date', String(startDateSec));

  if (typeof options.endDateSec === 'number' && Number.isFinite(options.endDateSec)) {
    targetUrl.searchParams.set('end-date', String(Math.floor(options.endDateSec)));
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };

  // Extract HTTP basic auth if present in the URL (https://username:password@bridge.simplefin.org/simplefin)
  if (targetUrl.username) {
    const authString = `${decodeURIComponent(targetUrl.username)}:${decodeURIComponent(targetUrl.password)}`;
    headers['Authorization'] = `Basic ${Buffer.from(authString).toString('base64')}`;
    targetUrl.username = '';
    targetUrl.password = '';
  }

  const startIso = new Date(startDateSec * 1000).toISOString().slice(0, 10);
  const endIso =
    typeof options.endDateSec === 'number' && Number.isFinite(options.endDateSec)
      ? new Date(Math.floor(options.endDateSec) * 1000).toISOString().slice(0, 10)
      : 'now';
  console.log(`Polling SimpleFIN Bridge: ${targetUrl.origin}${targetUrl.pathname} (${startIso} -> ${endIso})`);
  const response = await fetch(targetUrl.toString(), {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    console.warn(`SimpleFIN Bridge returned HTTP ${response.status}`);
    const err: any = new Error(`SimpleFIN Bridge request failed (HTTP ${response.status}).`);
    err.status = response.status;
    throw err;
  }

  const payload = await response.json();
  const payloadErrors: string[] = Array.isArray(payload.errors)
    ? payload.errors.map((e: any) => String(e))
    : [];
  if (payloadErrors.length > 0) {
    console.warn('SimpleFIN Bridge returned warnings:', payloadErrors);
  }

  const rawAccounts = payload.accounts || [];
  const normalizedTransactions: any[] = [];
  const normalizedAccounts: any[] = [];

  // Check for custom names stored in appSettings
  const customNamesSetting = await db.select().from(appSettings).where(eq(appSettings.key, 'custom_account_names')).limit(1);
  let customNamesMap: Record<string, string> = {};
  if (customNamesSetting.length > 0 && customNamesSetting[0].value) {
    try { customNamesMap = JSON.parse(customNamesSetting[0].value); } catch {}
  }

  for (const account of rawAccounts) {
    const rawAccountName = account.name || (account.org?.name ? `${account.org.name} Account` : 'Bank Account');
    const accountName = customNamesMap[String(account.id)] || rawAccountName;
    const balance = typeof account.balance === 'string' ? parseFloat(account.balance) : Number(account.balance || 0);
    const avail = typeof account['available-balance'] === 'string'
      ? parseFloat(account['available-balance'])
      : (account['available-balance'] !== undefined && account['available-balance'] !== null ? Number(account['available-balance']) : balance);

    const nowTs = Date.now();
    const rawHoldingsList = Array.isArray(account.holdings) ? account.holdings : [];
    const seenHoldingIds = new Set<string>();
    const normalizedHoldings: any[] = [];
    for (let hIdx = 0; hIdx < rawHoldingsList.length; hIdx++) {
      const parsed = normalizeSimpleFinHolding(String(account.id), rawHoldingsList[hIdx], hIdx, nowTs);
      if (!parsed) continue;
      let uniqueId = parsed.id;
      let suffix = 1;
      while (seenHoldingIds.has(uniqueId)) {
        uniqueId = `${parsed.id}_${suffix++}`;
      }
      seenHoldingIds.add(uniqueId);
      normalizedHoldings.push({ ...parsed, id: uniqueId });
    }

    normalizedAccounts.push({
      id: String(account.id),
      name: accountName,
      orgName: account.org?.name || null,
      balance: isNaN(balance) ? 0 : balance,
      availableBalance: isNaN(avail) ? null : avail,
      currency: typeof account.currency === 'string' && account.currency.trim() ? account.currency.trim().toUpperCase() : 'USD',
      type: account.type || 'account',
      updatedAt: nowTs,
      holdings: normalizedHoldings,
    });

    const txList = account.transactions || [];

    for (const tx of txList) {
      const parsedAmount = typeof tx.amount === 'string' ? parseFloat(tx.amount) : Number(tx.amount);
      const postedSec = typeof tx.posted === 'number' ? tx.posted : parseInt(tx.posted, 10);
      const transactedSec = typeof tx.transacted_at === 'number' ? tx.transacted_at : parseInt(tx.transacted_at, 10);
      const effectiveSec =
        !isNaN(postedSec) && postedSec > 0
          ? postedSec
          : !isNaN(transactedSec) && transactedSec > 0
            ? transactedSec
            : NaN;
      const dateStr = !isNaN(effectiveSec)
        ? new Date(effectiveSec * 1000).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0];

      normalizedTransactions.push({
        id: String(tx.id || `sfin_${account.id}_${tx.posted || tx.transacted_at || dateStr}_${tx.amount}`),
        date: dateStr,
        amount: isNaN(parsedAmount) ? 0 : parsedAmount,
        description: tx.description || tx.payee || tx.memo || 'Bank Transaction',
        accountName: accountName,
        accountId: String(account.id),
        status: tx.pending ? 'PENDING' : 'POSTED',
      });
    }
  }

  return {
    transactions: normalizedTransactions,
    accounts: normalizedAccounts,
    accountsCount: rawAccounts.length,
    errors: payloadErrors,
  };
}

// --- 4. Smart Transaction & Account Ingestion ---
async function processAccounts(incomingAccounts: any[]) {
  const customNamesSetting = await db.select().from(appSettings).where(eq(appSettings.key, 'custom_account_names')).limit(1);
  let customNamesMap: Record<string, string> = {};
  if (customNamesSetting.length > 0 && customNamesSetting[0].value) {
    try { customNamesMap = JSON.parse(customNamesSetting[0].value); } catch {}
  }

  const nowTs = Date.now();
  await db.transaction(async (txDb) => {
    for (const acc of incomingAccounts) {
      const finalName = customNamesMap[acc.id] || acc.name;
      await txDb.insert(accounts).values({
        id: acc.id,
        name: finalName,
        orgName: acc.orgName,
        balance: acc.balance,
        availableBalance: acc.availableBalance,
        currency: acc.currency,
        type: acc.type,
        updatedAt: nowTs
      }).onConflictDoUpdate({
        target: accounts.id,
        set: {
          name: finalName,
          orgName: acc.orgName,
          balance: acc.balance,
          availableBalance: acc.availableBalance,
          currency: acc.currency,
          type: acc.type,
          updatedAt: nowTs
        }
      });

      // Replace holdings when the provider returns positions; when holdings is empty, prune stale
      // rows if the account was liquidated or its balance dropped significantly below stored holdings
      // (while preserving holdings against transient empty-array glitches on unchanged accounts).
      if (Array.isArray(acc.holdings) && acc.holdings.length > 0) {
        await txDb.delete(accountHoldings).where(eq(accountHoldings.accountId, acc.id));
        for (const h of acc.holdings) {
          await txDb.insert(accountHoldings).values({
            id: h.id,
            accountId: acc.id,
            symbol: h.symbol || null,
            description: h.description || h.symbol || 'Position',
            shares: h.shares ?? null,
            marketValue: Number(h.marketValue) || 0,
            costBasis: h.costBasis != null && Number.isFinite(Number(h.costBasis)) ? Number(h.costBasis) : null,
            purchasePrice: h.purchasePrice != null && Number.isFinite(Number(h.purchasePrice)) ? Number(h.purchasePrice) : null,
            currency: h.currency || 'USD',
            updatedAt: nowTs,
          });
        }
      } else if (Array.isArray(acc.holdings) && acc.holdings.length === 0) {
        const existingHoldings = await txDb
          .select({ marketValue: accountHoldings.marketValue })
          .from(accountHoldings)
          .where(eq(accountHoldings.accountId, acc.id));
        if (existingHoldings.length > 0) {
          const existingTotal = existingHoldings.reduce((sum, h) => sum + Math.max(0, Number(h.marketValue) || 0), 0);
          const currentBalAbs = Math.abs(Number(acc.balance) || 0);
          if (currentBalAbs < 1 || existingTotal > Math.max(100, currentBalAbs * 1.25)) {
            await txDb.delete(accountHoldings).where(eq(accountHoldings.accountId, acc.id));
          }
        }
      }
    }
    await upsertAccountSnapshots(incomingAccounts, txDb);
  });
}

async function processTransactions(incomingTxs: any[]) {
  const learnedRules = await getLearnedCategoryRules();
  const overrides = await getCategoryOverrides();
  const rawPendingTxs = await db.select().from(transactions).where(eq(transactions.status, 'PENDING'));
  const existingPendingTxs = rawPendingTxs.map((pend) => ({
    ...pend,
    numAmount: Number(pend.amount),
    lowerAccountName: pend.accountName ? String(pend.accountName).toLowerCase() : '',
    parsedDate: pend.date ? new Date(String(pend.date).includes('T') ? pend.date : `${pend.date}T12:00:00`) : null,
    cleanedMerchant: cleanTransactionName(pend.description || '')
      .toLowerCase()
      .replace(/^pending\s*[-:]?\s*/i, '')
      .replace(/[^a-z0-9]/g, ''),
  }));
  const incomingIdSet = new Set(incomingTxs.map((t) => String(t.id)));
  const deletedPendingIds = new Set<string>();
  const nowTs = Date.now();

  await db.transaction(async (txDb) => {
    for (const tx of incomingTxs) {
      const manualOverride = overrides[tx.id] ? normalizeCategory(overrides[tx.id]) : null;
      const smartCategory = categorizeTransactionWithRules(tx.description, learnedRules, tx.amount);
      const category = manualOverride || ((smartCategory && smartCategory !== 'Other') ? smartCategory : (normalizeCategory(tx.category) || 'Other'));

      await txDb.insert(transactions).values({
        id: tx.id,
        date: tx.date,
        amount: tx.amount,
        description: tx.description,
        category,
        accountName: tx.accountName,
        accountId: tx.accountId || null,
        status: tx.status,
        createdAt: nowTs
      }).onConflictDoUpdate({
        target: transactions.id,
        set: {
          amount: tx.amount,
          description: tx.description,
          status: tx.status,
          ...(manualOverride || (smartCategory && smartCategory !== 'Needs Review') ? { category } : {}),
          accountName: tx.accountName,
          accountId: tx.accountId || null
        }
      });

      // Clean up at most ONE superseded PENDING shadow row when a POSTED transaction arrives for the same account, amount, and merchant within 4 days
      if (String(tx.status || '').toUpperCase() === 'POSTED' && existingPendingTxs.length > 0) {
        const txAmt = Number(tx.amount);
        const txDate = tx.date ? new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`) : null;
        const txMerchant = cleanTransactionName(tx.description || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const txLowerAccName = tx.accountName ? String(tx.accountName).toLowerCase() : '';

        for (const pend of existingPendingTxs) {
          if (pend.id === tx.id || incomingIdSet.has(pend.id) || deletedPendingIds.has(pend.id)) continue;
          const sameAcc =
            (tx.accountId && pend.accountId && String(tx.accountId) === String(pend.accountId)) ||
            (txLowerAccName && pend.lowerAccountName && txLowerAccName === pend.lowerAccountName);
          if (!sameAcc) continue;
          if (Math.abs(pend.numAmount - txAmt) >= 0.005) continue;

          const pendDate = pend.parsedDate;
          let diffDays = 999;
          if (txDate && pendDate && !isNaN(txDate.getTime()) && !isNaN(pendDate.getTime())) {
            diffDays = Math.abs(txDate.getTime() - pendDate.getTime()) / (1000 * 60 * 60 * 24);
          }
          if (diffDays > 4) continue;

          const pendMerchant = pend.cleanedMerchant;

          if (
            txMerchant.length >= 3 &&
            pendMerchant.length >= 3 &&
            (txMerchant === pendMerchant || txMerchant.includes(pendMerchant) || pendMerchant.includes(txMerchant))
          ) {
            await txDb.delete(transactions).where(eq(transactions.id, pend.id));
            deletedPendingIds.add(pend.id);
            break;
          }
        }
      }
    }
  });
}

// --- 5. SimpleFIN Bridge Configuration & Sync Endpoints ---

async function recordSyncTimestamp(): Promise<number> {
  const now = Date.now();
  try {
    await db.insert(appSettings).values({
      key: 'simplefin_last_synced_at',
      value: String(now)
    }).onConflictDoUpdate({
      target: appSettings.key,
      set: { value: String(now) }
    });
  } catch (e) {
    console.error('Failed to save simplefin_last_synced_at', e);
  }
  return now;
}

interface SimpleFinBackfillMeta {
  completedAt: number;
  months: number;
  syncedCount: number;
  accountsCount: number;
  chunksFetched: number;
  oldestDate: string | null;
  newestDate: string | null;
  partial: boolean;
  warnings: string[];
}

interface SimpleFinBackfillResult extends SimpleFinBackfillMeta {
  success: boolean;
  message: string;
  lastSyncedAt: number;
  mode: 'live' | 'disconnected';
}

const SIMPLEFIN_DEFAULT_BACKFILL_MONTHS = 18;
let activeHistoryBackfillPromise: Promise<SimpleFinBackfillResult> | null = null;
let activeHistoryBackfillMonths = SIMPLEFIN_DEFAULT_BACKFILL_MONTHS;

function isSimpleFinRateLimitWarning(errors: string[] = []): boolean {
  return errors.some((e) =>
    /rate\s*limit|too\s+many\s+requests|quota|slow\s+down|exceeded|throttl/i.test(String(e || ''))
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getStoredBackfillMeta(): Promise<SimpleFinBackfillMeta | null> {
  try {
    const saved = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'simplefin_history_backfill_meta'))
      .limit(1);
    if (saved.length > 0 && saved[0].value) {
      return JSON.parse(saved[0].value) as SimpleFinBackfillMeta;
    }
  } catch {}
  return null;
}

async function saveBackfillMeta(meta: SimpleFinBackfillMeta): Promise<void> {
  try {
    await db.insert(appSettings).values({
      key: 'simplefin_history_backfill_meta',
      value: JSON.stringify(meta),
    }).onConflictDoUpdate({
      target: appSettings.key,
      set: { value: JSON.stringify(meta) },
    });
    if (!meta.partial && meta.months >= 18) {
      await db.insert(appSettings).values({
        key: 'simplefin_18m_backfill_completed_at',
        value: String(meta.completedAt),
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: String(meta.completedAt) },
      });
    }
  } catch (e) {
    console.warn('[SimpleFIN Backfill] Failed to persist backfill metadata:', e);
  }
}

async function fetchHistoricalChunkWithFallback(
  accessUrl: string,
  startDateSec: number,
  endDateSec: number
): Promise<{ transactions: any[]; errors: string[]; requestsUsed: number }> {
  const DAY_SEC = 24 * 60 * 60;
  try {
    const res = await fetchFromSimpleFin(accessUrl, { startDateSec, endDateSec });
    return { transactions: res.transactions, errors: res.errors, requestsUsed: 1 };
  } catch (err: any) {
    const status = err?.status;
    const spanSec = endDateSec - startDateSec;
    // If SimpleFIN rejects an 80-day window due to a stricter bridge/institution cap, retry in <=40-day sub-chunks
    if ((status === 400 || status === 403) && spanSec > 45 * DAY_SEC) {
      console.warn(
        `[SimpleFIN Backfill] Window of ${Math.round(spanSec / DAY_SEC)}d returned HTTP ${status}; retrying in 40-day sub-chunks.`
      );
      const midSec = Math.floor((startDateSec + endDateSec) / 2);
      const overlapSec = 3 * DAY_SEC;
      const newerEnd = endDateSec;
      const newerStart = Math.max(startDateSec, midSec - overlapSec);
      const olderEnd = Math.min(endDateSec, midSec + overlapSec);
      const olderStart = startDateSec;

      const combinedTxs: any[] = [];
      const combinedErrors: string[] = [];
      let requestsUsed = 0;

      const subWindows: [number, number][] = [
        [newerStart, newerEnd],
        [olderStart, olderEnd],
      ];

      for (const [subStart, subEnd] of subWindows) {
        if (requestsUsed > 0) await sleepMs(450);
        const subRes = await fetchFromSimpleFin(accessUrl, {
          startDateSec: subStart,
          endDateSec: subEnd,
        });
        requestsUsed += 1;
        combinedTxs.push(...subRes.transactions);
        combinedErrors.push(...subRes.errors);
        if (isSimpleFinRateLimitWarning(subRes.errors)) break;
      }

      return { transactions: combinedTxs, errors: combinedErrors, requestsUsed };
    }
    throw err;
  }
}

async function runSimpleFinHistoricalBackfill(
  accessUrl: string,
  requestedMonths: number = SIMPLEFIN_DEFAULT_BACKFILL_MONTHS,
  options: { skipFirstChunk?: boolean; initialResult?: SimpleFinFetchResult } = {}
): Promise<SimpleFinBackfillResult> {
  if (activeHistoryBackfillPromise) {
    return activeHistoryBackfillPromise;
  }

  const months = Math.max(1, Math.min(24, Math.round(Number(requestedMonths) || SIMPLEFIN_DEFAULT_BACKFILL_MONTHS)));
  activeHistoryBackfillMonths = months;

  const task = (async (): Promise<SimpleFinBackfillResult> => {
    const DAY_SEC = 24 * 60 * 60;
    const RECENT_WINDOW_DAYS = 40;
    const CHUNK_WINDOW_DAYS = 80; // Safely within SimpleFIN Bridge's 90-day per-request cap
    const OVERLAP_DAYS = 5;       // Recommended 5-day boundary overlap so no posted tx is missed

    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const targetStartDate = new Date(nowMs);
    targetStartDate.setMonth(targetStartDate.getMonth() - months);
    const targetStartSec = Math.floor(targetStartDate.getTime() / 1000);

    const seenTxIds = new Set<string>();
    const warnings: string[] = [];
    let oldestDate: string | null = null;
    let newestDate: string | null = null;
    let chunksFetched = 0;
    let accountsCount = 0;
    let partial = false;

    const trackTransactions = (txs: any[]) => {
      for (const tx of txs) {
        if (tx?.id) seenTxIds.add(String(tx.id));
        const d = typeof tx?.date === 'string' ? tx.date.slice(0, 10) : '';
        if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
          if (!oldestDate || d < oldestDate) oldestDate = d;
          if (!newestDate || d > newestDate) newestDate = d;
        }
      }
    };

    const firstStartSec = Math.max(targetStartSec, nowSec - RECENT_WINDOW_DAYS * DAY_SEC);

    // Chunk 1: Most recent 40 days (validates credentials and updates fresh balances/snapshots)
    let firstResult: SimpleFinFetchResult;
    if (options.skipFirstChunk && options.initialResult) {
      firstResult = options.initialResult;
      chunksFetched += 1;
      accountsCount = firstResult.accountsCount;
      trackTransactions(firstResult.transactions);
      if (firstResult.errors.length > 0) warnings.push(...firstResult.errors);
    } else {
      firstResult = await fetchFromSimpleFin(accessUrl, { startDateSec: firstStartSec });
      chunksFetched += 1;
      accountsCount = firstResult.accountsCount;
      if (firstResult.accounts.length > 0) {
        await processAccounts(firstResult.accounts);
      }
      if (firstResult.transactions.length > 0) {
        await processTransactions(firstResult.transactions);
      }
      trackTransactions(firstResult.transactions);
      if (firstResult.errors.length > 0) warnings.push(...firstResult.errors);
    }

    if (isSimpleFinRateLimitWarning(firstResult.errors)) {
      partial = true;
    }

    // Subsequent historical chunks walking backward to targetStartSec
    let cursorEndSec = firstStartSec + OVERLAP_DAYS * DAY_SEC;
    let consecutiveEmptyChunks = 0;

    while (!partial && cursorEndSec > targetStartSec) {
      const chunkStartSec = Math.max(targetStartSec, cursorEndSec - CHUNK_WINDOW_DAYS * DAY_SEC);
      const chunkEndSec = cursorEndSec;

      await sleepMs(450);

      try {
        const chunkRes = await fetchHistoricalChunkWithFallback(accessUrl, chunkStartSec, chunkEndSec);
        chunksFetched += chunkRes.requestsUsed;

        if (chunkRes.errors.length > 0) {
          warnings.push(...chunkRes.errors);
        }

        if (chunkRes.transactions.length > 0) {
          await processTransactions(chunkRes.transactions);
          trackTransactions(chunkRes.transactions);
          consecutiveEmptyChunks = 0;
        } else {
          consecutiveEmptyChunks += 1;
        }

        if (isSimpleFinRateLimitWarning(chunkRes.errors)) {
          partial = true;
          console.warn('[SimpleFIN Backfill] Rate-limit warning received; stopping gracefully with fetched history saved.');
          break;
        }

        // Two consecutive empty 80-day windows (~5 months) across all accounts means banks have no older history
        if (consecutiveEmptyChunks >= 2) {
          console.log('[SimpleFIN Backfill] Reached institution history boundary (2 consecutive empty windows). Stopping early.');
          break;
        }
      } catch (chunkErr: any) {
        partial = true;
        const msg = chunkErr?.message || 'Historical window fetch interrupted';
        warnings.push(msg);
        console.warn('[SimpleFIN Backfill] Stopping historical backfill after chunk error (recent data preserved):', msg);
        break;
      }

      if (chunkStartSec <= targetStartSec) {
        break;
      }
      cursorEndSec = chunkStartSec + OVERLAP_DAYS * DAY_SEC;
    }

    const lastSyncedAt = await recordSyncTimestamp();
    const dedupedWarnings = Array.from(new Set(warnings)).slice(0, 5);
    const meta: SimpleFinBackfillMeta = {
      completedAt: Date.now(),
      months,
      syncedCount: seenTxIds.size,
      accountsCount,
      chunksFetched,
      oldestDate,
      newestDate,
      partial,
      warnings: dedupedWarnings,
    };
    await saveBackfillMeta(meta);

    const rangeLabel = oldestDate && newestDate ? ` (${oldestDate} to ${newestDate})` : '';
    const message = partial
      ? `Pulled ${seenTxIds.size} transactions${rangeLabel} across ${chunksFetched} windows before hitting a SimpleFIN limit.`
      : `Pulled ${seenTxIds.size} transactions${rangeLabel} across ${chunksFetched} windows (past ${months} months).`;

    console.log(`[SimpleFIN Backfill] ${message}`);

    return {
      success: true,
      mode: 'live',
      message,
      lastSyncedAt,
      ...meta,
    };
  })();

  activeHistoryBackfillPromise = task;
  try {
    return await task;
  } finally {
    if (activeHistoryBackfillPromise === task) {
      activeHistoryBackfillPromise = null;
    }
  }
}

app.get('/api/simplefin/status', async (_req, res) => {
  try {
    const accessUrl = await getStoredSimpleFinAccessUrl();
    const isLive = Boolean(accessUrl && accessUrl.startsWith('http'));

    let lastSyncedAt: number | null = null;
    try {
      const savedSync = await db.select().from(appSettings).where(eq(appSettings.key, 'simplefin_last_synced_at')).limit(1);
      if (savedSync.length > 0 && savedSync[0].value) {
        lastSyncedAt = parseInt(savedSync[0].value, 10);
      }
    } catch (e) {
      console.error('Error fetching simplefin_last_synced_at from db', e);
    }

    const lastBackfill = await getStoredBackfillMeta();

    res.json({
      connected: isLive,
      mode: isLive ? 'live' : 'disconnected',
      lastSyncedAt,
      backfillInProgress: Boolean(activeHistoryBackfillPromise),
      backfillTargetMonths: activeHistoryBackfillPromise ? activeHistoryBackfillMonths : null,
      lastBackfill,
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to check SimpleFIN status') });
  }
});

app.post('/api/simplefin/setup', syncLimiter, async (req, res) => {
  try {
    const { tokenOrUrl } = req.body;
    if (!tokenOrUrl || typeof tokenOrUrl !== 'string' || tokenOrUrl.trim().length === 0) {
      return res.status(400).json({ error: 'Please provide a valid SimpleFIN Setup Token or Access URL.' });
    }

    // Clear invalid flag first so newly submitted token can be attempted
    try {
      await db.insert(appSettings).values({
        key: 'simplefin_invalid_status',
        value: 'false'
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: 'false' }
      });
    } catch {}

    let accessUrl = tokenOrUrl.trim();
    if (!accessUrl.startsWith('http')) {
      // It's a setup token - claim it (SSRF-validated)
      accessUrl = await claimSimpleFinSetupToken(accessUrl);
    } else {
      await assertSafeSimpleFinUrl(accessUrl);
    }

    // Test connection by fetching recent accounts & transactions
    const testResult = await fetchFromSimpleFin(accessUrl);

    // Encrypt SimpleFIN Access URL with AES-256-GCM before storing in SQLite
    const storedValue = encryptSecretValue(accessUrl);
    await db.insert(appSettings).values({
      key: 'simplefin_access_url',
      value: storedValue
    }).onConflictDoUpdate({
      target: appSettings.key,
      set: { value: storedValue }
    });

    // Keep decrypted URL strictly in-memory (never expose credentials in process.env)
    runtimeSimpleFinAccessUrl = accessUrl;
    delete process.env.SIMPLEFIN_ACCESS_URL;
    delete process.env.SIMPLEFIN_SETUP_TOKEN;

    // Ingest the fetched accounts & transactions immediately
    if (testResult.accounts.length > 0) {
      await processAccounts(testResult.accounts);
    }
    if (testResult.transactions.length > 0) {
      await processTransactions(testResult.transactions);
    }

    const lastSyncedAt = await recordSyncTimestamp();

    // Kick off 18-month historical backfill in the background right after initial connect
    void runSimpleFinHistoricalBackfill(accessUrl, SIMPLEFIN_DEFAULT_BACKFILL_MONTHS, {
      skipFirstChunk: true,
      initialResult: testResult,
    }).catch((err: any) => {
      console.warn('[SimpleFIN Setup] Background 18-month backfill notice:', err?.message || err);
    });

    void recordAuditEvent('simplefin.setup', req, {
      accountsCount: testResult.accountsCount,
      transactionsCount: testResult.transactions.length,
    });
    res.json({
      success: true,
      message: `Connected to SimpleFIN Bridge! Found ${testResult.accountsCount} accounts and ${testResult.transactions.length} recent transactions. Pulling past 18 months of history in the background…`,
      accountsCount: testResult.accountsCount,
      transactionsCount: testResult.transactions.length,
      lastSyncedAt,
      backfillStarted: true,
    });
  } catch (error: any) {
    console.warn('SimpleFIN Setup Error:', error?.message || error);
    res.status(400).json({ error: safeClientError(error, 'Failed to connect SimpleFIN Bridge.') });
  }
});

app.post('/api/sync/backfill', syncLimiter, async (req, res) => {
  try {
    const accessUrl = await getStoredSimpleFinAccessUrl();
    if (!accessUrl) {
      return res.json({
        success: false,
        error: "SimpleFIN Bridge is not connected. Add your SimpleFIN Setup Token in Settings to sync live bank data.",
        mode: 'disconnected',
      });
    }

    const requestedMonths = Number(req.body?.months) || SIMPLEFIN_DEFAULT_BACKFILL_MONTHS;
    try {
      const result = await runSimpleFinHistoricalBackfill(accessUrl, requestedMonths);
      return res.json(result);
    } catch (bridgeErr: any) {
      const isAuthError = bridgeErr.status === 401 || bridgeErr.status === 403 ||
        String(bridgeErr.message).includes('403') || String(bridgeErr.message).includes('Forbidden');

      if (isAuthError) {
        console.warn('[SimpleFIN Backfill] Connection credentials expired/forbidden (HTTP 403). Clearing invalid access url.');
        await markSimpleFinInvalid();
        return res.json({
          success: false,
          mode: 'disconnected',
          error: "Your SimpleFIN Bridge authorization has expired or is forbidden (HTTP 403). Please reconnect your SimpleFIN Bridge token.",
        });
      }

      console.warn('[SimpleFIN Backfill Notice]:', bridgeErr.message);
      return res.json({
        success: false,
        error: safeClientError(bridgeErr, 'SimpleFIN historical backfill failed.'),
        mode: 'live',
      });
    }
  } catch (error: any) {
    console.warn('Backfill handler notice:', error.message);
    res.json({ success: false, error: safeClientError(error, 'Backfill failed.'), mode: 'disconnected' });
  }
});

let activeLiveSyncPromise: Promise<{
  syncedCount: number;
  accountsCount: number;
  lastSyncedAt: number;
}> | null = null;

async function runLiveSimpleFinSync(
  accessUrl: string,
  trigger: 'manual' | 'cron' = 'manual'
): Promise<{
  syncedCount: number;
  accountsCount: number;
  lastSyncedAt: number;
}> {
  if (activeLiveSyncPromise) {
    return activeLiveSyncPromise;
  }
  const task = (async () => {
    const runId = await startSyncRun(trigger);
    try {
      const result = await fetchFromSimpleFin(accessUrl);
      if (result.accounts.length > 0) {
        await processAccounts(result.accounts);
      }
      if (result.transactions.length > 0) {
        await processTransactions(result.transactions);
      }
      const lastSyncedAt = await recordSyncTimestamp();
      await finishSyncRun(runId, {
        status: result.errors.length > 0 ? 'partial' : 'success',
        accountsCount: result.accountsCount,
        transactionsAdded: result.transactions.length,
      });
      return {
        syncedCount: result.transactions.length,
        accountsCount: result.accountsCount,
        lastSyncedAt,
      };
    } catch (err: any) {
      await finishSyncRun(runId, {
        status: 'error',
        errorMessage: err?.message || 'SimpleFIN sync failed',
      });
      throw err;
    }
  })();
  activeLiveSyncPromise = task;
  try {
    return await task;
  } finally {
    if (activeLiveSyncPromise === task) {
      activeLiveSyncPromise = null;
    }
  }
}

app.post('/api/sync', syncLimiter, async (req, res) => {
  try {
    const accessUrl = await getStoredSimpleFinAccessUrl();

    if (accessUrl) {
      const requestedMonths = Number(req.body?.months);
      if (Number.isFinite(requestedMonths) && requestedMonths >= 2) {
        console.log(`Connecting to live SimpleFIN Bridge for ${requestedMonths}-month historical backfill...`);
        try {
          const backfillRes = await runSimpleFinHistoricalBackfill(accessUrl, requestedMonths);
          return res.json(backfillRes);
        } catch (bridgeErr: any) {
          const isAuthError = bridgeErr.status === 401 || bridgeErr.status === 403 ||
            String(bridgeErr.message).includes('403') || String(bridgeErr.message).includes('Forbidden');
          if (isAuthError) {
            await markSimpleFinInvalid();
            void recordAuditEvent('simplefin.invalidated', req, { reason: 'http_403' });
            return res.json({
              success: false,
              mode: 'disconnected',
              error: "Your SimpleFIN Bridge authorization has expired or is forbidden (HTTP 403). Please reconnect your SimpleFIN Bridge token.",
            });
          }
          return res.json({ success: false, error: safeClientError(bridgeErr, 'Sync failed.'), mode: 'live' });
        }
      }

      console.log("Connecting to live SimpleFIN Bridge...");
      try {
        const syncRes = await runLiveSimpleFinSync(accessUrl, 'manual');

        return res.json({
          success: true,
          message: `Synced ${syncRes.syncedCount} transactions across ${syncRes.accountsCount} accounts via SimpleFIN Bridge.`,
          syncedCount: syncRes.syncedCount,
          accountsCount: syncRes.accountsCount,
          mode: 'live',
          lastSyncedAt: syncRes.lastSyncedAt,
        });
      } catch (bridgeErr: any) {
        const isAuthError = bridgeErr.status === 401 || bridgeErr.status === 403 ||
          String(bridgeErr.message).includes('403') || String(bridgeErr.message).includes('Forbidden');

        if (isAuthError) {
          console.warn('[SimpleFIN] Connection credentials expired/forbidden (HTTP 403). Clearing invalid access url.');
          await markSimpleFinInvalid();
          void recordAuditEvent('simplefin.invalidated', req, { reason: 'http_403' });

          return res.json({
            success: false,
            mode: 'disconnected',
            error: "Your SimpleFIN Bridge authorization has expired or is forbidden (HTTP 403). Please reconnect your SimpleFIN Bridge token.",
          });
        }

        console.warn('[SimpleFIN Sync Notice]:', bridgeErr.message);
        return res.json({
          success: false,
          error: safeClientError(bridgeErr, 'SimpleFIN sync failed.'),
          mode: 'live'
        });
      }
    }

    return res.json({
      success: false,
      error: "SimpleFIN Bridge is not connected. Add your SimpleFIN Setup Token in Settings to sync live bank data.",
      mode: 'disconnected',
    });
  } catch (error: any) {
    console.warn('Sync handler notice:', error.message);
    res.json({ success: false, error: safeClientError(error, 'Sync failed.'), mode: 'disconnected' });
  }
});

// Auto-sync background cron: sync accounts every 1 hour (3,600,000 ms)
const hourlySyncTimer = setInterval(async () => {
  try {
    if (activeHistoryBackfillPromise || activeLiveSyncPromise) {
      console.log('[Auto-Sync] Skipping hourly tick while another sync or backfill is in progress.');
      return;
    }
    const accessUrl = await getStoredSimpleFinAccessUrl();
    if (accessUrl && accessUrl.startsWith('http')) {
      console.log('[Auto-Sync] Initiating hourly automated bank sync...');
      try {
        await runLiveSimpleFinSync(accessUrl, 'cron');
        console.log(`[Auto-Sync] Hourly bank sync completed successfully.`);
      } catch (syncErr: any) {
        const isAuthError = syncErr.status === 401 || syncErr.status === 403 ||
          String(syncErr.message).includes('403') || String(syncErr.message).includes('Forbidden');
        if (isAuthError) {
          console.warn('[Auto-Sync] SimpleFIN Bridge token is forbidden or expired (HTTP 403). Deactivating auto-sync until reconfigured.');
          await markSimpleFinInvalid();
          void recordAuditEvent('simplefin.invalidated', { actor: 'cron', ip: null }, { reason: 'http_403' });
        } else {
          console.warn('[Auto-Sync] Notice during hourly auto-sync:', syncErr.message);
        }
      }
    }
  } catch (e: any) {
    console.warn('[Auto-Sync] Notice during background cron check:', e?.message || e);
  }
}, 60 * 60 * 1000);
hourlySyncTimer.unref();


// --- 5. Authenticated AES-256-GCM Encrypted Backups (List, Create, Download, Verify, Restore) ---
const BACKUP_FILENAME_RE = /^backup_\d+\.db\.enc$/;

function getBackupsDir(): string {
  return path.join(process.cwd(), 'backups');
}

function resolveSafeBackupPath(filenameRaw: string): string | null {
  const base = path.basename(String(filenameRaw || '').trim());
  if (!BACKUP_FILENAME_RE.test(base)) return null;
  const backupDir = path.resolve(getBackupsDir());
  const full = path.resolve(backupDir, base);
  if (!full.startsWith(backupDir + path.sep)) return null;
  return full;
}

app.get('/api/backup/list', async (_req, res) => {
  try {
    const keyStatus = getEncryptionKeyStatus();
    const backupDir = getBackupsDir();
    let backups: { filename: string; sizeBytes: number; createdAt: number }[] = [];
    if (fs.existsSync(backupDir)) {
      const entries = await fs.promises.readdir(backupDir);
      const matched = entries.filter((name) => BACKUP_FILENAME_RE.test(name)).sort().reverse();
      backups = await Promise.all(
        matched.map(async (filename) => {
          const stat = await fs.promises.stat(path.join(backupDir, filename));
          const tsMatch = /^backup_(\d+)\.db\.enc$/.exec(filename);
          const createdAt = tsMatch ? Number(tsMatch[1]) : stat.mtimeMs;
          return {
            filename,
            sizeBytes: stat.size,
            createdAt: Number.isFinite(createdAt) ? createdAt : stat.mtimeMs,
          };
        })
      );
    }
    const logs = await db
      .select()
      .from(backupLogs)
      .orderBy(desc(backupLogs.timestamp), desc(backupLogs.id))
      .limit(30)
      .catch(() => []);

    return res.json({
      encryptionConfigured: keyStatus.configured,
      encryptionReason: keyStatus.reason,
      backups,
      logs,
    });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to list backups.') });
  }
});

app.get('/api/backup/download/:filename', backupLimiter, async (req, res) => {
  try {
    const fullPath = resolveSafeBackupPath(req.params.filename || '');
    if (!fullPath) {
      return res.status(400).json({ error: 'Invalid backup filename.' });
    }
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }
    const safeName = path.basename(fullPath);
    void recordAuditEvent('backup.download', req, { filename: safeName });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    return res.sendFile(fullPath);
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to download backup.') });
  }
});

app.post('/api/backup/verify', backupLimiter, validateBody(backupVerifySchema), async (req, res) => {
  let tmpPath: string | null = null;
  try {
    const passphrase = getConfiguredEncryptionPassphrase();
    if (!passphrase) {
      return res.status(400).json({
        error: 'DATABASE_ENCRYPTION_KEY must be configured (>=16 chars) to verify encrypted backups.',
      });
    }
    const fullPath = resolveSafeBackupPath(req.body.filename);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }

    const encryptedBytes = await fs.promises.readFile(fullPath);
    const decryptedBytes = decryptBufferAesGcm(encryptedBytes, passphrase);

    const backupDir = getBackupsDir();
    tmpPath = path.join(backupDir, `.tmp_verify_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.db`);
    await fs.promises.writeFile(tmpPath, decryptedBytes, { mode: 0o600 });

    const integrity = await verifySqliteFileIntegrity(tmpPath);
    const safeName = path.basename(fullPath);
    void recordAuditEvent('backup.verify', req, {
      filename: safeName,
      ok: integrity.ok,
      integrityCheck: integrity.integrityCheck,
    });

    return res.json({
      filename: safeName,
      ...integrity,
    });
  } catch (error: any) {
    return res.status(400).json({
      ok: false,
      error: safeClientError(error, 'Failed to decrypt or verify backup integrity.'),
    });
  } finally {
    if (tmpPath) {
      for (const p of [tmpPath, `${tmpPath}-wal`, `${tmpPath}-shm`]) {
        await fs.promises.unlink(p).catch(() => {});
      }
    }
  }
});

app.post('/api/backup/restore', destructiveLimiter, validateBody(backupRestoreSchema), async (req, res) => {
  let tmpRestorePath: string | null = null;
  let tmpSafetySnapPath: string | null = null;
  try {
    const passphrase = getConfiguredEncryptionPassphrase();
    if (!passphrase) {
      return res.status(400).json({
        error: 'DATABASE_ENCRYPTION_KEY must be configured (>=16 chars) to restore encrypted backups.',
      });
    }
    const fullPath = resolveSafeBackupPath(req.body.filename);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Backup file not found.' });
    }

    const backupDir = getBackupsDir();
    await fs.promises.mkdir(backupDir, { recursive: true, mode: 0o700 });

    // 1. Decrypt and verify integrity BEFORE touching live database
    const encryptedBytes = await fs.promises.readFile(fullPath);
    const decryptedBytes = decryptBufferAesGcm(encryptedBytes, passphrase);
    const nowTs = Date.now();
    tmpRestorePath = path.join(backupDir, `.tmp_restore_${nowTs}_${crypto.randomBytes(6).toString('hex')}.db`);
    await fs.promises.writeFile(tmpRestorePath, decryptedBytes, { mode: 0o600 });

    const integrity = await verifySqliteFileIntegrity(tmpRestorePath);
    if (!integrity.ok) {
      return res.status(400).json({
        error: `Backup integrity check failed (${integrity.integrityCheck}); live database was NOT modified.`,
      });
    }

    // 2. Create encrypted pre-restore safety snapshot of current live database
    const dbPath = getResolvedDatabasePath();
    if (fs.existsSync(dbPath)) {
      const safetyBackupName = `backup_${nowTs}.db.enc`;
      tmpSafetySnapPath = path.join(backupDir, `.tmp_prerestore_${nowTs}_${crypto.randomBytes(6).toString('hex')}.db`);
      await createConsistentDatabaseSnapshot(tmpSafetySnapPath);
      await createEncryptedBackupFile(tmpSafetySnapPath, path.join(backupDir, safetyBackupName));
    }

    // 3. Flush WAL and atomically replace DB file (cleaning stale WAL/SHM sidecars)
    await checkpointDatabase();
    const stagedTarget = `${dbPath}.restore_staging`;
    await fs.promises.copyFile(tmpRestorePath, stagedTarget);
    await fs.promises.chmod(stagedTarget, 0o600);
    await fs.promises.rename(stagedTarget, dbPath);
    for (const sidecar of [`${dbPath}-wal`, `${dbPath}-shm`]) {
      await fs.promises.unlink(sidecar).catch(() => {});
    }

    const safeName = path.basename(fullPath);
    void recordAuditEvent('backup.restore', req, {
      filename: safeName,
      integrityCheck: integrity.integrityCheck,
      tables: integrity.tables,
    });

    return res.json({
      success: true,
      filename: safeName,
      integrityCheck: integrity.integrityCheck,
      tables: integrity.tables,
      requiresRestart: true,
      message: 'Verified backup restored cleanly. Restart the server process to reload fresh SQLite handles.',
    });
  } catch (error: any) {
    return res.status(500).json({ error: safeClientError(error, 'Failed to restore backup.') });
  } finally {
    for (const base of [tmpRestorePath, tmpSafetySnapPath]) {
      if (!base) continue;
      for (const p of [base, `${base}-wal`, `${base}-shm`]) {
        await fs.promises.unlink(p).catch(() => {});
      }
    }
  }
});

app.post('/api/backup', backupLimiter, async (req, res) => {
  let tmpSnapshotPath: string | null = null;
  try {
    const keyStatus = getEncryptionKeyStatus();
    if (!keyStatus.configured) {
      return res.status(400).json({
        error: keyStatus.reason || 'DATABASE_ENCRYPTION_KEY must be configured (>=16 chars) before creating encrypted backups.',
      });
    }

    const backupDir = getBackupsDir();
    await fs.promises.mkdir(backupDir, { recursive: true, mode: 0o700 });

    const dbPath = getResolvedDatabasePath();
    if (!fs.existsSync(dbPath)) {
      console.error(`Backup failed: database file not found at ${dbPath}`);
      return res.status(404).json({ error: 'Database file not found.' });
    }

    const nowTs = Date.now();
    const backupFileName = `backup_${nowTs}.db.enc`;
    const destPath = path.join(backupDir, backupFileName);
    tmpSnapshotPath = path.join(backupDir, `.tmp_vacuum_${nowTs}_${crypto.randomBytes(6).toString('hex')}.db`);

    await createConsistentDatabaseSnapshot(tmpSnapshotPath);
    await createEncryptedBackupFile(tmpSnapshotPath, destPath);
    await pruneBackupFiles(backupDir, 30);

    await db.insert(backupLogs).values({
      timestamp: Date.now(),
      status: 'SUCCESS',
      details: `Encrypted backup (AES-256-GCM): ${backupFileName}`
    });
    void recordAuditEvent('backup.create', req, { filename: backupFileName });
    res.json({ success: true, filename: backupFileName, message: 'Database encrypted (AES-256-GCM) and backed up securely.' });
  } catch (error: any) {
    console.error('Backup Error:', error);
    await db.insert(backupLogs).values({ timestamp: Date.now(), status: 'FAILED', details: 'Encrypted backup failed' }).catch(() => {});
    res.status(500).json({ error: safeClientError(error, 'Failed to create encrypted backup.') });
  } finally {
    if (tmpSnapshotPath) {
      for (const p of [tmpSnapshotPath, `${tmpSnapshotPath}-wal`, `${tmpSnapshotPath}-shm`]) {
        await fs.promises.unlink(p).catch(() => {});
      }
    }
  }
});

function parseSafeUpdatedAt(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : Date.now();
}

async function loadLayoutPayload(): Promise<{ layoutConfig: any; updatedAt: number }> {
  let savedLayout = await db.select().from(appSettings).where(eq(appSettings.key, 'layout_config')).limit(1);
  let savedTime = await db.select().from(appSettings).where(eq(appSettings.key, 'layout_config_updated_at')).limit(1);

  const resolvedDbDir = path.dirname(getResolvedDatabasePath());
  const candidateBackupPaths = Array.from(
    new Set([
      path.join(resolvedDbDir, 'layout_backup.json'),
      path.join(process.cwd(), 'db', 'layout_backup.json'),
      '/app/db/layout_backup.json',
    ])
  );

  if (savedLayout.length === 0) {
    for (const backupPath of candidateBackupPaths) {
      if (fs.existsSync(backupPath)) {
        try {
          const backupData = stripDangerousKeys(JSON.parse(await fs.promises.readFile(backupPath, 'utf-8')));
          if (backupData && backupData.layoutConfig && typeof backupData.layoutConfig === 'object' && !Array.isArray(backupData.layoutConfig)) {
            console.log('[Auto-Restore] Restoring layout config from persistent backup file:', backupPath);
            const layoutJson = JSON.stringify(backupData.layoutConfig);
            await db.insert(appSettings).values({
              key: 'layout_config',
              value: layoutJson,
            }).onConflictDoUpdate({ target: appSettings.key, set: { value: layoutJson } });

            const tVal = String(parseSafeUpdatedAt(backupData.updatedAt));
            await db.insert(appSettings).values({
              key: 'layout_config_updated_at',
              value: tVal,
            }).onConflictDoUpdate({ target: appSettings.key, set: { value: tVal } });

            savedLayout = [{ key: 'layout_config', value: layoutJson }];
            savedTime = [{ key: 'layout_config_updated_at', value: tVal }];
            break;
          }
        } catch (backupErr) {
          console.error(`Failed to restore layout config from backup file ${backupPath}:`, backupErr);
        }
      }
    }
  }

  if (savedLayout.length > 0 && savedLayout[0].value) {
    const config = safeJsonParse<any>(savedLayout[0].value, null);
    if (config) {
      const parsedTime = savedTime.length > 0 && savedTime[0].value ? Number(savedTime[0].value) : 0;
      const updatedAt = Number.isFinite(parsedTime) && parsedTime >= 0 ? parsedTime : 0;
      return { layoutConfig: config, updatedAt };
    }
  }
  return { layoutConfig: null, updatedAt: 0 };
}

async function loadAccountSettingsPayload() {
  const allSettingsRows = await db.select().from(appSettings);
  const settingsMap: Record<string, string> = {};
  for (const row of allSettingsRows) {
    settingsMap[row.key] = row.value;
  }

  const resolvedDbDir = path.dirname(getResolvedDatabasePath());
  const candidateBackupPaths = Array.from(
    new Set([
      path.join(resolvedDbDir, 'settings_backup.json'),
      path.join(process.cwd(), 'db', 'settings_backup.json'),
    ])
  );
  const backupPath = candidateBackupPaths.find((p) => fs.existsSync(p));
  if (!settingsMap['settings_updated_at'] && backupPath) {
    try {
      const backupData = stripDangerousKeys(JSON.parse(await fs.promises.readFile(backupPath, 'utf-8')));
      console.log('[Auto-Restore] Restoring account-settings from persistent backup file:', backupPath);
      if (backupData && typeof backupData === 'object' && !Array.isArray(backupData)) {
        const entriesToRestore: [string, any][] = [
          ['custom_account_names', backupData.customNames],
          ['account_classifications', backupData.classifications],
          ['account_visibility', backupData.visibility],
          ['account_ownership', backupData.ownership],
          ['account_ownership_colors', backupData.ownershipColors],
          ['owner_profiles', backupData.ownerProfiles],
          ['show_zakat_tab', backupData.showZakatTab !== undefined && backupData.showZakatTab !== null ? String(backupData.showZakatTab) : null],
          ['hidden_tabs', backupData.hiddenTabs],
          ['sidebar_nav_groups', backupData.sidebarNavGroups],
          ['zakat_settings', backupData.zakatSettings],
          ['goals_plan', backupData.goalsPlan],
          ['card_rewards_state', backupData.cardRewards],
          ['rental_properties', backupData.rentalProperties],
          ['rental_expenses', backupData.rentalExpenses],
          ['rental_upgrades', backupData.rentalUpgrades],
          ['finance_tracker_data', stripLegacyPlaidTokens(backupData.financeTrackerData)],
          ['graph_account_filters', backupData.graphAccountFilters],
          ['spending_hidden_categories', backupData.spendingHiddenCategories],
          ['global_plot_granularity', backupData.globalPlotGranularity || null],
          ['plot_granularities', backupData.plotGranularities],
          ['chart_colors', backupData.chartColors],
          ['emergency_fund_account_id', backupData.emergencyFundAccountId || null],
          ['emergency_fund_config', backupData.emergencyFundConfig || null],
          ['settings_updated_at', String(parseSafeUpdatedAt(backupData.updatedAt))],
        ];

        await db.transaction(async (txDb) => {
          for (const [key, val] of entriesToRestore) {
            if (val === undefined || val === null) continue;
            const strVal = typeof val === 'string' ? val : JSON.stringify(val);
            settingsMap[key] = strVal;
            await txDb.insert(appSettings).values({ key, value: strVal }).onConflictDoUpdate({
              target: appSettings.key,
              set: { value: strVal },
            });
          }
        });
      }
    } catch (backupErr) {
      console.error('Failed to restore settings from backup file:', backupErr);
    }
  }

  const parsedUpdatedAt = settingsMap['settings_updated_at'] ? Number(settingsMap['settings_updated_at']) : 0;
  return {
    customNames: safeJsonParse(settingsMap['custom_account_names'], {}),
    classifications: safeJsonParse(settingsMap['account_classifications'], {}),
    visibility: safeJsonParse(settingsMap['account_visibility'], {}),
    ownership: safeJsonParse(settingsMap['account_ownership'], {}),
    ownershipColors: safeJsonParse(settingsMap['account_ownership_colors'], null),
    ownerProfiles: safeJsonParse(settingsMap['owner_profiles'], null),
    showZakatTab: settingsMap['show_zakat_tab'] ? settingsMap['show_zakat_tab'] === 'true' : null,
    hiddenTabs: safeJsonParse(settingsMap['hidden_tabs'], null),
    sidebarNavGroups: safeJsonParse(settingsMap['sidebar_nav_groups'], null),
    zakatSettings: safeJsonParse(settingsMap['zakat_settings'], null),
    goalsPlan: safeJsonParse(settingsMap['goals_plan'], null),
    cardRewards: stripDangerousKeys(safeJsonParse(settingsMap['card_rewards_state'], null)),
    rentalProperties: safeJsonParse(settingsMap['rental_properties'], null),
    rentalExpenses: safeJsonParse(settingsMap['rental_expenses'], null),
    rentalUpgrades: safeJsonParse(settingsMap['rental_upgrades'], null),
    financeTrackerData: stripLegacyPlaidTokens(safeJsonParse(settingsMap['finance_tracker_data'], null)),
    graphAccountFilters: safeJsonParse(settingsMap['graph_account_filters'], null),
    spendingHiddenCategories: safeJsonParse(settingsMap['spending_hidden_categories'], null),
    globalPlotGranularity: settingsMap['global_plot_granularity'] || null,
    plotGranularities: safeJsonParse(settingsMap['plot_granularities'], null),
    chartColors: safeJsonParse(settingsMap['chart_colors'], null),
    emergencyFundAccountId: settingsMap['emergency_fund_account_id'] || null,
    emergencyFundConfig: safeJsonParse(settingsMap['emergency_fund_config'], null),
    updatedAt: Number.isFinite(parsedUpdatedAt) && parsedUpdatedAt >= 0 ? parsedUpdatedAt : 0,
  };
}

// Single-roundtrip startup hydration endpoint (replaces 7 separate boot API requests)
app.get('/api/bootstrap', async (_req, res) => {
  try {
    const [
      layout,
      accountSettings,
      allTxs,
      allAccs,
      initialSnaps,
      learnedRules,
      accessUrl,
      savedSync,
      splitsMap,
      lastSyncRun,
    ] = await Promise.all([
      loadLayoutPayload(),
      loadAccountSettingsPayload(),
      db.select().from(transactions).orderBy(desc(transactions.date)),
      loadAccountsWithHoldings(),
      db.select().from(accountBalanceSnapshots),
      getLearnedCategoryRules(),
      getStoredSimpleFinAccessUrl().catch(() => null),
      db.select().from(appSettings).where(eq(appSettings.key, 'simplefin_last_synced_at')).limit(1).catch(() => []),
      getAllTransactionSplitsMap(),
      getLastSyncRun(),
    ]);

    const todayStr = getLocalDateKey();
    let snaps = initialSnaps;
    if (allAccs.length > 0 && !snaps.some((s) => s.date === todayStr)) {
      await upsertAccountSnapshots(allAccs.map((a) => ({ id: a.id, balance: Number(a.balance) || 0 })));
      snaps = await db.select().from(accountBalanceSnapshots);
    }
    snaps.sort((a, b) => a.date.localeCompare(b.date));

    const isLive = Boolean(accessUrl && accessUrl.startsWith('http'));
    const lastSyncedAt =
      savedSync.length > 0 && savedSync[0].value ? parseInt(savedSync[0].value, 10) : null;

    res.json({
      layout,
      accountSettings,
      transactions: allTxs,
      accounts: allAccs,
      accountSnapshots: snaps.map((s) => ({
        accountId: s.accountId,
        date: s.date,
        balance: Number(s.balance),
      })),
      learnedRules,
      transactionSplits: splitsMap,
      lastSyncRun,
      simpleFinStatus: {
        connected: isLive,
        mode: isLive ? 'live' : 'disconnected',
        lastSyncedAt,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load dashboard data') });
  }
});

// --- Layout & App Settings Persistence Endpoints ---

app.get('/api/layout', async (_req, res) => {
  try {
    const payload = await loadLayoutPayload();
    return res.json(payload);
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load layout') });
  }
});

app.post('/api/layout', validateBody(layoutSaveSchema), async (req, res) => {
  try {
    const { layoutConfig, updatedAt } = req.body;

    const sanitizedLayout = stripDangerousKeys(layoutConfig);
    const valueStr = JSON.stringify(sanitizedLayout);
    const safeUpdatedAt = parseSafeUpdatedAt(updatedAt);
    const timeVal = String(safeUpdatedAt);

    await db.transaction(async (txDb) => {
      await txDb.insert(appSettings).values({
        key: 'layout_config',
        value: valueStr,
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: valueStr }
      });

      await txDb.insert(appSettings).values({
        key: 'layout_config_updated_at',
        value: timeVal,
      }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: timeVal }
      });
    });

    res.json({ success: true, updatedAt: safeUpdatedAt });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to save layout') });
  }
});

app.get('/api/account-settings', async (_req, res) => {
  try {
    const payload = await loadAccountSettingsPayload();
    res.json(payload);
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to load settings') });
  }
});

app.post('/api/account-settings', validateBody(accountSettingsSchema), async (req, res) => {
  try {
    const cleanBody = stripDangerousKeys(req.body || {});
    const {
      customNames,
      classifications,
      visibility,
      ownership,
      ownershipColors,
      ownerProfiles,
      showZakatTab,
      hiddenTabs,
      sidebarNavGroups,
      zakatSettings,
      goalsPlan,
      cardRewards,
      rentalProperties,
      rentalExpenses,
      rentalUpgrades,
      financeTrackerData: rawFinanceTrackerData,
      graphAccountFilters,
      spendingHiddenCategories,
      globalPlotGranularity,
      plotGranularities,
      chartColors,
      emergencyFundAccountId,
      emergencyFundConfig,
      updatedAt,
    } = cleanBody;

    const safeUpdatedAt = parseSafeUpdatedAt(updatedAt);
    const timeVal = String(safeUpdatedAt);

    let sanitizedEmergencyFundConfig: {
      mode: 'all' | 'custom';
      accountIds: string[];
      targetMonths: number;
      updatedAt: number;
    } | undefined = undefined;
    if (emergencyFundConfig && typeof emergencyFundConfig === 'object' && !Array.isArray(emergencyFundConfig)) {
      const cfgMode = emergencyFundConfig.mode === 'custom' ? 'custom' : 'all';
      const rawIds = Array.isArray(emergencyFundConfig.accountIds) ? emergencyFundConfig.accountIds : [];
      const accountIds: string[] =
        cfgMode === 'custom'
          ? Array.from(
              new Set<string>(
                rawIds
                  .filter((id: unknown): id is string => typeof id === 'string')
                  .map((id: string) => id.trim())
                  .filter((id: string) => Boolean(id) && id !== 'all' && id !== 'custom')
              )
            )
          : [];
      const rawTarget = Number(emergencyFundConfig.targetMonths);
      const targetMonths = Number.isFinite(rawTarget) && rawTarget >= 1 && rawTarget <= 36 ? Math.round(rawTarget) : 6;
      const rawCfgUpdatedAt = Number(emergencyFundConfig.updatedAt);
      sanitizedEmergencyFundConfig = {
        mode: cfgMode,
        accountIds,
        targetMonths,
        updatedAt: Number.isFinite(rawCfgUpdatedAt) && rawCfgUpdatedAt > 0 ? Math.floor(rawCfgUpdatedAt) : safeUpdatedAt,
      };
    }

    const financeTrackerData = stripLegacyPlaidTokens(rawFinanceTrackerData);
    const isPlainObj = (v: unknown): v is Record<string, any> =>
      Boolean(v) && typeof v === 'object' && !Array.isArray(v);
    let mergedPlotGrans: Record<string, string> | undefined = undefined;
    let mergedChartColors: Record<string, string> | undefined = undefined;
    let persistedEmergencyFundAccountId: string | undefined = undefined;

    const txResult = await db.transaction(async (txDb) => {
      if (isPlainObj(customNames)) {
        await txDb.insert(appSettings).values({
          key: 'custom_account_names',
          value: JSON.stringify(customNames),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(customNames) } });
      }

      if (isPlainObj(classifications)) {
        await txDb.insert(appSettings).values({
          key: 'account_classifications',
          value: JSON.stringify(classifications),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(classifications) } });
      }

      if (isPlainObj(visibility)) {
        await txDb.insert(appSettings).values({
          key: 'account_visibility',
          value: JSON.stringify(visibility),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(visibility) } });
      }

      if (isPlainObj(ownership)) {
        await txDb.insert(appSettings).values({
          key: 'account_ownership',
          value: JSON.stringify(ownership),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(ownership) } });
      }

      if (isPlainObj(ownershipColors)) {
        await txDb.insert(appSettings).values({
          key: 'account_ownership_colors',
          value: JSON.stringify(ownershipColors),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(ownershipColors) } });
      }

      if (isPlainObj(ownerProfiles)) {
        await txDb.insert(appSettings).values({
          key: 'owner_profiles',
          value: JSON.stringify(ownerProfiles),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(ownerProfiles) } });
      }

      if (typeof showZakatTab === 'boolean') {
        await txDb.insert(appSettings).values({
          key: 'show_zakat_tab',
          value: String(showZakatTab),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: String(showZakatTab) } });
      }

      if (Array.isArray(hiddenTabs)) {
        await txDb.insert(appSettings).values({
          key: 'hidden_tabs',
          value: JSON.stringify(hiddenTabs),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(hiddenTabs) } });
      }

      if (Array.isArray(sidebarNavGroups)) {
        await txDb.insert(appSettings).values({
          key: 'sidebar_nav_groups',
          value: JSON.stringify(sidebarNavGroups),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(sidebarNavGroups) } });
      }

      if (isPlainObj(zakatSettings)) {
        const incomingRawTs = Number(zakatSettings.updatedAt);
        const incomingTs = Number.isFinite(incomingRawTs) && incomingRawTs > 0 ? incomingRawTs : 0;
        let existingUpdatedAt = 0;
        try {
          const cur = await txDb
            .select()
            .from(appSettings)
            .where(eq(appSettings.key, 'zakat_settings'))
            .limit(1);
          if (cur[0]?.value) {
            const existingParsed = JSON.parse(cur[0].value);
            const curTs = Number(existingParsed?.updatedAt);
            if (Number.isFinite(curTs) && curTs > 0) existingUpdatedAt = curTs;
          }
        } catch {}

        // Reject stale overwrites when SQLite already holds a strictly newer ZakatStore
        if (!(existingUpdatedAt > 0 && incomingTs < existingUpdatedAt)) {
          await txDb.insert(appSettings).values({
            key: 'zakat_settings',
            value: JSON.stringify(zakatSettings),
          }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(zakatSettings) } });
        }
      }

      if (isPlainObj(goalsPlan)) {
        await txDb.insert(appSettings).values({
          key: 'goals_plan',
          value: JSON.stringify(goalsPlan),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(goalsPlan) } });
      }

      let cardRewardsPersisted = false;
      let cardRewardsSkippedStale = false;
      if (isPlainObj(cardRewards)) {
        const serverNow = Date.now();
        const incomingRawTs = Number(cardRewards.updatedAt);
        const incomingTs =
          Number.isFinite(incomingRawTs) && incomingRawTs > 0 && incomingRawTs <= serverNow + 366 * 86_400_000
            ? incomingRawTs
            : serverNow;
        let existingUpdatedAt = 0;
        let existingCardCount = 0;
        try {
          const cur = await txDb
            .select()
            .from(appSettings)
            .where(eq(appSettings.key, 'card_rewards_state'))
            .limit(1);
          if (cur[0]?.value) {
            const existingParsed = JSON.parse(cur[0].value);
            const curTs = Number(existingParsed?.updatedAt);
            // Recover automatically if a legacy/poisoned future timestamp (> +1d) ever got stored
            if (Number.isFinite(curTs) && curTs > 0 && curTs <= serverNow + 366 * 86_400_000) {
              existingUpdatedAt = curTs;
            }
            if (Array.isArray(existingParsed?.cards)) {
              existingCardCount = existingParsed.cards.length;
            }
          }
        } catch {}

        if (existingUpdatedAt > 0 && incomingTs < existingUpdatedAt) {
          cardRewardsSkippedStale = true;
        } else {
          const normalizedCardRewards: Record<string, any> = { ...cardRewards, updatedAt: incomingTs };
          await txDb.insert(appSettings).values({
            key: 'card_rewards_state',
            value: JSON.stringify(normalizedCardRewards),
          }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(normalizedCardRewards) } });
          cardRewardsPersisted = true;
          const nextCardCount = Array.isArray(normalizedCardRewards.cards) ? normalizedCardRewards.cards.length : 0;
          if (nextCardCount < existingCardCount) {
            void recordAuditEvent('card_rewards.cards_removed', req, {
              before: existingCardCount,
              after: nextCardCount,
            });
          }
        }
      }

      if (Array.isArray(rentalProperties)) {
        await txDb.insert(appSettings).values({
          key: 'rental_properties',
          value: JSON.stringify(rentalProperties),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(rentalProperties) } });
      }

      if (Array.isArray(rentalExpenses)) {
        await txDb.insert(appSettings).values({
          key: 'rental_expenses',
          value: JSON.stringify(rentalExpenses),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(rentalExpenses) } });
      }

      if (Array.isArray(rentalUpgrades)) {
        await txDb.insert(appSettings).values({
          key: 'rental_upgrades',
          value: JSON.stringify(rentalUpgrades),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(rentalUpgrades) } });
      }

      if (isPlainObj(financeTrackerData)) {
        await txDb.insert(appSettings).values({
          key: 'finance_tracker_data',
          value: JSON.stringify(financeTrackerData),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(financeTrackerData) } });
      }

      if (isPlainObj(graphAccountFilters)) {
        await txDb.insert(appSettings).values({
          key: 'graph_account_filters',
          value: JSON.stringify(graphAccountFilters),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(graphAccountFilters) } });
      }

      if (Array.isArray(spendingHiddenCategories)) {
        await txDb.insert(appSettings).values({
          key: 'spending_hidden_categories',
          value: JSON.stringify(spendingHiddenCategories),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(spendingHiddenCategories) } });
      }

      if (globalPlotGranularity && typeof globalPlotGranularity === 'string') {
        await txDb.insert(appSettings).values({
          key: 'global_plot_granularity',
          value: globalPlotGranularity,
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: globalPlotGranularity } });
      }

      if (typeof emergencyFundAccountId === 'string') {
        persistedEmergencyFundAccountId = emergencyFundAccountId;
        await txDb.insert(appSettings).values({
          key: 'emergency_fund_account_id',
          value: emergencyFundAccountId,
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: emergencyFundAccountId } });
      }

      if (sanitizedEmergencyFundConfig !== undefined) {
        const cfgStr = JSON.stringify(sanitizedEmergencyFundConfig);
        await txDb.insert(appSettings).values({
          key: 'emergency_fund_config',
          value: cfgStr,
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: cfgStr } });
        if (typeof emergencyFundAccountId !== 'string') {
          const legacyVal =
            sanitizedEmergencyFundConfig.mode === 'all'
              ? 'all'
              : sanitizedEmergencyFundConfig.accountIds.length === 1
                ? sanitizedEmergencyFundConfig.accountIds[0]
                : 'custom';
          persistedEmergencyFundAccountId = legacyVal;
          await txDb.insert(appSettings).values({
            key: 'emergency_fund_account_id',
            value: legacyVal,
          }).onConflictDoUpdate({ target: appSettings.key, set: { value: legacyVal } });
        }
      }

      if (isPlainObj(plotGranularities)) {
        let existingGrans: Record<string, string> = {};
        try {
          const cur = await txDb.select().from(appSettings).where(eq(appSettings.key, 'plot_granularities')).limit(1);
          if (cur[0]?.value) existingGrans = stripDangerousKeys(JSON.parse(cur[0].value));
        } catch {}
        mergedPlotGrans = { ...existingGrans, ...plotGranularities };
        await txDb.insert(appSettings).values({
          key: 'plot_granularities',
          value: JSON.stringify(mergedPlotGrans),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(mergedPlotGrans) } });
      }

      if (isPlainObj(chartColors)) {
        let existingColors: Record<string, string> = {};
        try {
          const cur = await txDb.select().from(appSettings).where(eq(appSettings.key, 'chart_colors')).limit(1);
          if (cur[0]?.value) existingColors = stripDangerousKeys(JSON.parse(cur[0].value));
        } catch {}
        const nextColors: Record<string, string> = { ...existingColors };
        for (const [k, v] of Object.entries(chartColors)) {
          if (typeof v === 'string' && v.trim()) {
            nextColors[k] = v.trim();
          } else {
            delete nextColors[k];
          }
        }
        mergedChartColors = nextColors;
        await txDb.insert(appSettings).values({
          key: 'chart_colors',
          value: JSON.stringify(mergedChartColors),
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(mergedChartColors) } });
      }

      const hasOtherSettingsFields = Object.keys(cleanBody).some(
        (k) => k !== 'cardRewards' && k !== 'updatedAt' && cleanBody[k] !== undefined
      );
      if (!cardRewardsSkippedStale || hasOtherSettingsFields) {
        await txDb.insert(appSettings).values({
          key: 'settings_updated_at',
          value: timeVal,
        }).onConflictDoUpdate({ target: appSettings.key, set: { value: timeVal } });
      }
      return { cardRewardsPersisted, cardRewardsSkippedStale };
    });

    if (txResult.cardRewardsPersisted) {
      try {
        const backupPath = path.join(path.dirname(getResolvedDatabasePath()), 'settings_backup.json');
        let backupObj: Record<string, any> = {};
        if (fs.existsSync(backupPath)) {
          try {
            const parsed = stripDangerousKeys(JSON.parse(await fs.promises.readFile(backupPath, 'utf-8')));
            if (isPlainObj(parsed)) backupObj = parsed;
          } catch {}
        }
        const curRow = await db
          .select()
          .from(appSettings)
          .where(eq(appSettings.key, 'card_rewards_state'))
          .limit(1);
        if (curRow[0]?.value) {
          backupObj.cardRewards = JSON.parse(curRow[0].value);
          backupObj.updatedAt = safeUpdatedAt;
          const tmpPath = `${backupPath}.${process.pid}.${Date.now()}.tmp`;
          await fs.promises.mkdir(path.dirname(backupPath), { recursive: true });
          await fs.promises.writeFile(tmpPath, JSON.stringify(backupObj), 'utf-8');
          await fs.promises.rename(tmpPath, backupPath);
        }
      } catch {
        // Non-fatal backup mirror write
      }
    }

    res.json({
      success: true,
      updatedAt: safeUpdatedAt,
      ...(txResult.cardRewardsSkippedStale ? { cardRewardsSkippedStale: true } : {}),
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to save settings') });
  }
});

// --- 8. Hardened Git Updater & System Update Endpoints ---
let activeHttpServer: any = null;

function getConfiguredAutoUpdateBranch(): string | null {
  const raw = (process.env.AUTO_UPDATE_BRANCH || '').trim();
  if (!raw) return null;
  try {
    return assertSafeGitBranch(raw);
  } catch {
    return null;
  }
}

const configuredUpdateBranch = getConfiguredAutoUpdateBranch();
const isProductionMode = process.env.NODE_ENV === 'production';
// Blind background auto-poll is disabled by default for supply-chain safety (set AUTO_UPDATE_POLL_MINUTES=5 to opt in)
const rawPollMinutes = Number(process.env.AUTO_UPDATE_POLL_MINUTES ?? 0);
const autoUpdatePollMinutes = Number.isFinite(rawPollMinutes) && rawPollMinutes > 0 ? Math.max(1, rawPollMinutes) : 0;
const autoUpdateEnabled = process.env.AUTO_UPDATE_FROM_GIT !== 'false';
const autoRestartOnGitPush = process.env.AUTO_RESTART_ON_GIT_PUSH === 'true';

const systemUpdateState: {
  gitAvailable: boolean;
  branch: string;
  currentCommit: string | null;
  currentMessage: string | null;
  remoteCommit: string | null;
  remoteMessage: string | null;
  commitsBehind: number;
  updateAvailable: boolean;
  status: 'idle' | 'checking' | 'updating' | 'restarting' | 'error';
  lastCheckedAt: number | null;
  lastError: string | null;
  autoPollEnabled: boolean;
  autoRestartEnabled: boolean;
  pollIntervalMinutes: number;
} = {
  gitAvailable: false,
  branch: configuredUpdateBranch || 'main',
  currentCommit: null,
  currentMessage: null,
  remoteCommit: null,
  remoteMessage: null,
  commitsBehind: 0,
  updateAvailable: false,
  status: 'idle',
  lastCheckedAt: null,
  lastError: null,
  autoPollEnabled: isProductionMode && autoUpdateEnabled && autoUpdatePollMinutes > 0,
  autoRestartEnabled: isProductionMode && autoUpdateEnabled && autoRestartOnGitPush,
  pollIntervalMinutes: autoUpdatePollMinutes,
};

let updateCheckPromise: Promise<typeof systemUpdateState> | null = null;
let updateApplyInProgress = false;

async function runGit(args: string[], opts: { cwd: string; timeout?: number; withAuth?: boolean }) {
  return execFileAsync('git', args, {
    cwd: opts.cwd,
    timeout: opts.timeout ?? 15_000,
    env: opts.withAuth
      ? buildEphemeralGitEnv(process.env)
      : { ...buildSanitizedChildEnv(process.env), GIT_TERMINAL_PROMPT: '0' },
  });
}

async function ensureGitOriginConfigured(): Promise<boolean> {
  const cwd = process.cwd();
  const gitDir = path.join(cwd, '.git');
  const repoUrl = (process.env.GITHUB_REPO_URL || '').trim();
  const hasRealRepoUrl = Boolean(
    repoUrl &&
      repoUrl !== 'https://github.com/your-username/your-repo-name.git' &&
      !isPlaceholderSecret(repoUrl)
  );

  if (!fs.existsSync(gitDir)) {
    if (!hasRealRepoUrl || !autoUpdateEnabled) return false;
    try {
      const cleanUrl = sanitizeGitHubRepoUrl(repoUrl);
      await runGit(['init'], { cwd, timeout: 10_000 });
      await runGit(['remote', 'add', 'origin', cleanUrl], { cwd, timeout: 10_000 }).catch(() =>
        runGit(['remote', 'set-url', 'origin', cleanUrl], { cwd, timeout: 10_000 })
      );
    } catch {
      return false;
    }
  } else {
    // Scrub any legacy embedded PAT credentials out of .git/config on disk!
    try {
      const { stdout: originRaw } = await runGit(['remote', 'get-url', 'origin'], { cwd, timeout: 5_000 });
      const originUrl = originRaw.trim();
      if (/^https:\/\/[^@\s]+@github\.com\//i.test(originUrl)) {
        const cleanUrl = sanitizeGitHubRepoUrl(originUrl);
        await runGit(['remote', 'set-url', 'origin', cleanUrl], { cwd, timeout: 5_000 });
        console.log('[Security] Scrubbed embedded GitHub token from .git/config remote URL.');
      }
    } catch {
      // ignore if origin cannot be read
    }
  }
  return fs.existsSync(gitDir);
}

async function readLocalGitHead() {
  const cwd = process.cwd();
  if (!fs.existsSync(path.join(cwd, '.git'))) return;
  systemUpdateState.gitAvailable = true;
  try {
    const [{ stdout: branchOut }, { stdout: shaOut }, { stdout: msgOut }] = await Promise.all([
      runGit(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, timeout: 5_000 }),
      runGit(['rev-parse', '--short', 'HEAD'], { cwd, timeout: 5_000 }),
      runGit(['log', '-1', '--format=%s'], { cwd, timeout: 5_000 }),
    ]);
    const branchRaw = branchOut.trim();
    const envBranch = getConfiguredAutoUpdateBranch();
    try {
      systemUpdateState.branch =
        envBranch || (branchRaw && branchRaw !== 'HEAD' ? assertSafeGitBranch(branchRaw) : 'main');
    } catch {
      systemUpdateState.branch = envBranch || 'main';
    }
    systemUpdateState.currentCommit = shaOut.trim() || null;
    systemUpdateState.currentMessage = msgOut.trim() || null;
  } catch {
    // ignore if repo has no commits yet
  }
}

async function checkForUpdates(): Promise<typeof systemUpdateState> {
  if (updateApplyInProgress) return systemUpdateState;
  if (updateCheckPromise) return updateCheckPromise;

  updateCheckPromise = (async () => {
    const cwd = process.cwd();
    const prevStatus = systemUpdateState.status;
    systemUpdateState.status = 'checking';
    systemUpdateState.lastError = null;
    try {
      const hasGit = await ensureGitOriginConfigured();
      if (!hasGit) {
        systemUpdateState.gitAvailable = false;
        systemUpdateState.updateAvailable = false;
        systemUpdateState.status = 'idle';
        systemUpdateState.lastCheckedAt = Date.now();
        return systemUpdateState;
      }

      await readLocalGitHead();
      const targetBranch = assertSafeGitBranch(getConfiguredAutoUpdateBranch() || systemUpdateState.branch || 'main');
      await runGit(['fetch', '--quiet', 'origin', '--', targetBranch], {
        cwd,
        timeout: 25_000,
        withAuth: true,
      });

      const remoteRef = `origin/${targetBranch}`;
      const [{ stdout: countOut }, { stdout: remoteShaOut }, { stdout: remoteMsgOut }] = await Promise.all([
        runGit(['rev-list', '--count', `HEAD..${remoteRef}`], { cwd, timeout: 5_000 }),
        runGit(['rev-parse', '--short', remoteRef], { cwd, timeout: 5_000 }),
        runGit(['log', '-1', '--format=%s', remoteRef], { cwd, timeout: 5_000 }),
      ]);

      const behind = Number.parseInt(countOut.trim(), 10) || 0;
      systemUpdateState.commitsBehind = behind;
      systemUpdateState.remoteCommit = remoteShaOut.trim() || null;
      systemUpdateState.remoteMessage = remoteMsgOut.trim() || null;
      systemUpdateState.updateAvailable = behind > 0;
      systemUpdateState.status = prevStatus === 'updating' || prevStatus === 'restarting' ? prevStatus : 'idle';
      systemUpdateState.lastCheckedAt = Date.now();
    } catch (err: any) {
      systemUpdateState.status = 'error';
      systemUpdateState.lastError = sanitizeGitOutput(err?.stderr || err?.message || 'Failed to check GitHub for updates');
      systemUpdateState.lastCheckedAt = Date.now();
    } finally {
      updateCheckPromise = null;
    }
    return systemUpdateState;
  })();

  return updateCheckPromise;
}

async function applyUpdateAndRestart(): Promise<{ started: boolean; message: string }> {
  if (!autoUpdateEnabled) {
    return { started: false, message: 'Git updates are disabled (AUTO_UPDATE_FROM_GIT=false).' };
  }
  if (updateApplyInProgress) {
    return { started: true, message: 'Update is already in progress.' };
  }
  const hasGit = await ensureGitOriginConfigured();
  if (!hasGit) {
    return { started: false, message: 'Git repository is not initialized in this container.' };
  }

  updateApplyInProgress = true;
  systemUpdateState.status = 'updating';
  systemUpdateState.lastError = null;

  (async () => {
    const cwd = process.cwd();
    const targetBranch = assertSafeGitBranch(getConfiguredAutoUpdateBranch() || systemUpdateState.branch || 'main');
    const remoteRef = `origin/${targetBranch}`;
    try {
      console.log(`[Auto-Update] Fetching latest commits from ${remoteRef}...`);
      await runGit(['fetch', '--quiet', 'origin', '--', targetBranch], {
        cwd,
        timeout: 30_000,
        withAuth: true,
      });

      const { stdout: diffOut } = await runGit(['diff', '--name-only', 'HEAD', remoteRef], {
        cwd,
        timeout: 10_000,
      }).catch(() => ({ stdout: '' }));
      const changedFiles = diffOut.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const depsChanged = changedFiles.some((f) => f === 'package.json' || f === 'package-lock.json');

      await runGit(['reset', '--hard', remoteRef], { cwd, timeout: 20_000 });
      await readLocalGitHead();

      const sanitizedNpmEnv = buildSanitizedChildEnv(process.env);
      if (depsChanged || !fs.existsSync(path.join(cwd, 'node_modules', '.bin', 'esbuild'))) {
        console.log('[Auto-Update] Dependencies changed — running npm ci...');
        await execFileAsync('npm', ['ci', '--include=dev'], { cwd, timeout: 180_000, env: sanitizedNpmEnv }).catch(() =>
          execFileAsync('npm', ['install', '--include=dev'], { cwd, timeout: 180_000, env: sanitizedNpmEnv })
        );
      }

      console.log('[Auto-Update] Building updated production bundle...');
      await execFileAsync('npm', ['run', 'build'], { cwd, timeout: 180_000, env: sanitizedNpmEnv });

      systemUpdateState.commitsBehind = 0;
      systemUpdateState.updateAvailable = false;
      systemUpdateState.status = 'restarting';

      console.log(`[Auto-Update] Build complete (${systemUpdateState.currentCommit}). Checkpointing SQLite and restarting...`);
      await checkpointDatabase();

      setTimeout(() => {
        const forceExitTimer = setTimeout(() => process.exit(0), 2000);
        forceExitTimer.unref();
        if (activeHttpServer && typeof activeHttpServer.close === 'function') {
          activeHttpServer.close(() => {
            clearTimeout(forceExitTimer);
            process.exit(0);
          });
        } else {
          clearTimeout(forceExitTimer);
          process.exit(0);
        }
      }, 450);
    } catch (err: any) {
      updateApplyInProgress = false;
      systemUpdateState.status = 'error';
      systemUpdateState.lastError = sanitizeGitOutput(err?.stderr || err?.message || 'Update failed');
      console.error('[Auto-Update] Update failed:', systemUpdateState.lastError);
    }
  })();

  return { started: true, message: 'Pulling latest commit and rebuilding production bundle...' };
}

// Initialize local git info at startup & scrub any legacy token from .git/config
ensureGitOriginConfigured().then(() => readLocalGitHead()).catch(() => {});
let autoUpdateInitialTimer: NodeJS.Timeout | null = null;
let autoUpdatePollTimer: NodeJS.Timeout | null = null;
if (systemUpdateState.autoPollEnabled) {
  const pollMs = autoUpdatePollMinutes * 60 * 1000;
  autoUpdateInitialTimer = setTimeout(() => {
    checkForUpdates().then((state) => {
      if (state.updateAvailable && state.autoRestartEnabled) {
        console.log(`[Auto-Update] New commit detected (${state.remoteCommit}). Applying update automatically...`);
        applyUpdateAndRestart().catch(() => {});
      }
    }).catch(() => {});
  }, 45_000);
  autoUpdateInitialTimer.unref();

  autoUpdatePollTimer = setInterval(() => {
    checkForUpdates().then((state) => {
      if (state.updateAvailable && state.autoRestartEnabled) {
        console.log(`[Auto-Update] New commit detected (${state.remoteCommit}). Applying update automatically...`);
        applyUpdateAndRestart().catch(() => {});
      }
    }).catch(() => {});
  }, pollMs);
  autoUpdatePollTimer.unref();
}

// ============================================================================
// ZAKAT LIVE SPOT PRICES (Gold, Silver, Crypto, FX) with Cache & SQLite Fallback
// ============================================================================
const ZAKAT_TROY_OZ_GRAMS = 31.1034768;
const ZAKAT_SPOT_CACHE_KEY = 'zakat_spot_prices_cache';
const METALS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;   // 6 hours
const CRYPTO_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const FORCE_REFRESH_COOLDOWN_MS = 15 * 1000;

interface ZakatMetalsCache {
  goldPerGram: number;
  silverPerGram: number;
  source: string;
  updatedAt: string;
  fetchedAtMs: number;
}

interface ZakatFxCache {
  rates: Record<string, number>;
  updatedAt: string;
  fetchedAtMs: number;
}

let zakatMetalsCache: ZakatMetalsCache | null = null;
let zakatFxCache: ZakatFxCache | null = null;
let zakatLastForceRefreshMs = 0;
const MAX_ZAKAT_CRYPTO_CACHE_SIZE = 200;
const zakatCryptoCache = new Map<string, { priceUsd: number; fetchedAtMs: number }>();

let inflightMetalsPromise: Promise<{ goldPerGram: number; silverPerGram: number; source: string } | null> | null = null;
let inflightFxPromise: Promise<Record<string, number> | null> | null = null;
const inflightCryptoPromises = new Map<string, Promise<number | null>>();

function setZakatCryptoCacheEntry(sym: string, priceUsd: number, fetchedAtMs: number) {
  if (!zakatCryptoCache.has(sym) && zakatCryptoCache.size >= MAX_ZAKAT_CRYPTO_CACHE_SIZE) {
    for (const [k, v] of zakatCryptoCache.entries()) {
      if (fetchedAtMs - v.fetchedAtMs >= CRYPTO_CACHE_TTL_MS) {
        zakatCryptoCache.delete(k);
      }
      if (zakatCryptoCache.size < MAX_ZAKAT_CRYPTO_CACHE_SIZE) break;
    }
    while (zakatCryptoCache.size >= MAX_ZAKAT_CRYPTO_CACHE_SIZE) {
      const oldestKey = zakatCryptoCache.keys().next().value;
      if (oldestKey === undefined) break;
      zakatCryptoCache.delete(oldestKey);
    }
  }
  zakatCryptoCache.set(sym, { priceUsd, fetchedAtMs });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 5000): Promise<any> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'PersonalFinanceDashboard/1.0',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchLiveMetalsSpot(): Promise<{ goldPerGram: number; silverPerGram: number; source: string } | null> {
  // Tier 1: gold-api.com (keyless, fast, USD per troy ounce)
  try {
    const [xau, xag] = await Promise.all([
      fetchJsonWithTimeout('https://api.gold-api.com/price/XAU', 5000),
      fetchJsonWithTimeout('https://api.gold-api.com/price/XAG', 5000),
    ]);
    const xauOz = Number(xau?.price);
    const xagOz = Number(xag?.price);
    if (Number.isFinite(xauOz) && xauOz > 500 && Number.isFinite(xagOz) && xagOz > 5) {
      return {
        goldPerGram: xauOz / ZAKAT_TROY_OZ_GRAMS,
        silverPerGram: xagOz / ZAKAT_TROY_OZ_GRAMS,
        source: 'gold-api.com',
      };
    }
  } catch {}

  // Tier 2: goldprice.org live USD feed (USD per troy ounce)
  try {
    const data = await fetchJsonWithTimeout('https://data-asg.goldprice.org/dbXRates/USD', 5000);
    const item = Array.isArray(data?.items) ? data.items[0] : null;
    const xauOz = Number(item?.xauPrice);
    const xagOz = Number(item?.xagPrice);
    if (Number.isFinite(xauOz) && xauOz > 500 && Number.isFinite(xagOz) && xagOz > 5) {
      return {
        goldPerGram: xauOz / ZAKAT_TROY_OZ_GRAMS,
        silverPerGram: xagOz / ZAKAT_TROY_OZ_GRAMS,
        source: 'goldprice.org',
      };
    }
  } catch {}

  // Tier 3: Yahoo Finance futures chart (GC=F gold, SI=F silver, USD per troy ounce)
  try {
    const [gc, si] = await Promise.all([
      fetchJsonWithTimeout('https://query1.finance.yahoo.com/v8/finance/chart/GC=F?interval=1d&range=1d', 5000),
      fetchJsonWithTimeout('https://query1.finance.yahoo.com/v8/finance/chart/SI=F?interval=1d&range=1d', 5000),
    ]);
    const xauOz = Number(gc?.chart?.result?.[0]?.meta?.regularMarketPrice);
    const xagOz = Number(si?.chart?.result?.[0]?.meta?.regularMarketPrice);
    if (Number.isFinite(xauOz) && xauOz > 500 && Number.isFinite(xagOz) && xagOz > 5) {
      return {
        goldPerGram: xauOz / ZAKAT_TROY_OZ_GRAMS,
        silverPerGram: xagOz / ZAKAT_TROY_OZ_GRAMS,
        source: 'yahoo-finance',
      };
    }
  } catch {}

  return null;
}

function fetchLiveMetalsSpotCoalesced(): Promise<{ goldPerGram: number; silverPerGram: number; source: string } | null> {
  if (!inflightMetalsPromise) {
    inflightMetalsPromise = fetchLiveMetalsSpot().finally(() => {
      inflightMetalsPromise = null;
    });
  }
  return inflightMetalsPromise;
}

async function fetchLiveFxRates(): Promise<Record<string, number> | null> {
  try {
    const data = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD', 5000);
    if (data?.rates && typeof data.rates === 'object' && Number(data.rates.USD) === 1) {
      const cleaned: Record<string, number> = { USD: 1 };
      for (const [k, v] of Object.entries(data.rates)) {
        const n = Number(v);
        if (/^[A-Z]{3}$/.test(k) && Number.isFinite(n) && n > 0) {
          cleaned[k] = n;
        }
      }
      return cleaned;
    }
  } catch {}
  return null;
}

function fetchLiveFxRatesCoalesced(): Promise<Record<string, number> | null> {
  if (!inflightFxPromise) {
    inflightFxPromise = fetchLiveFxRates().finally(() => {
      inflightFxPromise = null;
    });
  }
  return inflightFxPromise;
}

async function fetchLiveCryptoSpot(symbol: string): Promise<number | null> {
  try {
    const data = await fetchJsonWithTimeout(
      `https://api.coinbase.com/v2/prices/${encodeURIComponent(symbol)}-USD/spot`,
      4500
    );
    const amt = Number(data?.data?.amount);
    if (Number.isFinite(amt) && amt > 0) return amt;
  } catch {}
  return null;
}

function fetchLiveCryptoSpotCoalesced(symbol: string): Promise<number | null> {
  const existing = inflightCryptoPromises.get(symbol);
  if (existing) return existing;
  const p = fetchLiveCryptoSpot(symbol).finally(() => {
    inflightCryptoPromises.delete(symbol);
  });
  inflightCryptoPromises.set(symbol, p);
  return p;
}

app.get('/api/zakat/spot-prices', async (req, res) => {
  try {
    const now = Date.now();
    const wantsForce = req.query.force === '1' || req.query.force === 'true';
    const allowForce = wantsForce && now - zakatLastForceRefreshMs >= FORCE_REFRESH_COOLDOWN_MS;
    if (allowForce) {
      zakatLastForceRefreshMs = now;
    }

    // Hydrate from SQLite fallback if memory cache is empty
    let savedSpotCache: any = null;
    if (!zakatMetalsCache || !zakatFxCache) {
      try {
        const saved = await db
          .select()
          .from(appSettings)
          .where(eq(appSettings.key, ZAKAT_SPOT_CACHE_KEY))
          .limit(1);
        if (saved.length > 0 && saved[0].value) {
          const parsed = JSON.parse(saved[0].value);
          savedSpotCache = parsed;
          if (!zakatMetalsCache && Number(parsed?.goldPerGram) > 0 && Number(parsed?.silverPerGram) > 0) {
            zakatMetalsCache = {
              goldPerGram: Number(parsed.goldPerGram),
              silverPerGram: Number(parsed.silverPerGram),
              source: String(parsed.source || 'cached'),
              updatedAt: String(parsed.updatedAt || new Date(0).toISOString()),
              fetchedAtMs: Number(parsed.fetchedAtMs) || 0,
            };
          }
          if (
            !zakatFxCache &&
            parsed?.fxRates &&
            typeof parsed.fxRates === 'object' &&
            Object.keys(parsed.fxRates).length > 1
          ) {
            zakatFxCache = {
              rates: parsed.fxRates,
              updatedAt: String(parsed.fxUpdatedAt || parsed.updatedAt || new Date(0).toISOString()),
              fetchedAtMs: Number(parsed.fxFetchedAtMs) || 0,
            };
          }
        }
      } catch {}
    }

    let metalsStale = false;
    let metalsUpdated = false;
    const metalsExpired = !zakatMetalsCache || now - zakatMetalsCache.fetchedAtMs >= METALS_CACHE_TTL_MS;
    if (allowForce || metalsExpired) {
      const fresh = await fetchLiveMetalsSpotCoalesced();
      if (fresh) {
        zakatMetalsCache = {
          goldPerGram: Number(fresh.goldPerGram.toFixed(4)),
          silverPerGram: Number(fresh.silverPerGram.toFixed(4)),
          source: fresh.source,
          updatedAt: new Date(now).toISOString(),
          fetchedAtMs: now,
        };
        metalsUpdated = true;
      } else {
        metalsStale = true;
      }
    }

    let fxStale = false;
    let fxUpdated = false;
    const hasMemoryLiveFx = Boolean(zakatFxCache && Object.keys(zakatFxCache.rates || {}).length > 1);
    const fxExpired = !hasMemoryLiveFx || now - zakatFxCache!.fetchedAtMs >= FX_CACHE_TTL_MS;
    if (allowForce || fxExpired) {
      const freshFx = await fetchLiveFxRatesCoalesced();
      if (freshFx) {
        zakatFxCache = {
          rates: freshFx,
          updatedAt: new Date(now).toISOString(),
          fetchedAtMs: now,
        };
        fxUpdated = true;
      } else {
        fxStale = true;
      }
    }
    if (!zakatFxCache || Object.keys(zakatFxCache.rates || {}).length <= 1) {
      fxStale = true;
    }

    // Persist updated metals and/or FX cache to SQLite without ever overwriting cached FX rates with { USD: 1 }
    if (metalsUpdated || fxUpdated) {
      try {
        let prevCache: any = savedSpotCache;
        if (!prevCache) {
          try {
            const existingRow = await db
              .select()
              .from(appSettings)
              .where(eq(appSettings.key, ZAKAT_SPOT_CACHE_KEY))
              .limit(1);
            if (existingRow[0]?.value) {
              prevCache = JSON.parse(existingRow[0].value);
            }
          } catch {}
        }

        const hasLiveFx = Boolean(zakatFxCache && Object.keys(zakatFxCache.rates || {}).length > 1);
        const prevHasLiveFx = Boolean(
          prevCache?.fxRates && typeof prevCache.fxRates === 'object' && Object.keys(prevCache.fxRates).length > 1
        );
        const payload = JSON.stringify({
          goldPerGram: zakatMetalsCache?.goldPerGram ?? prevCache?.goldPerGram ?? null,
          silverPerGram: zakatMetalsCache?.silverPerGram ?? prevCache?.silverPerGram ?? null,
          source: zakatMetalsCache?.source ?? prevCache?.source ?? 'cached',
          updatedAt: zakatMetalsCache?.updatedAt ?? prevCache?.updatedAt ?? null,
          fetchedAtMs: zakatMetalsCache?.fetchedAtMs ?? prevCache?.fetchedAtMs ?? 0,
          fxRates: hasLiveFx ? zakatFxCache!.rates : prevHasLiveFx ? prevCache.fxRates : { USD: 1 },
          fxUpdatedAt: hasLiveFx
            ? zakatFxCache!.updatedAt
            : prevHasLiveFx
              ? prevCache.fxUpdatedAt || prevCache.updatedAt || null
              : null,
          fxFetchedAtMs: hasLiveFx ? zakatFxCache!.fetchedAtMs : prevHasLiveFx ? Number(prevCache.fxFetchedAtMs) || 0 : 0,
        });
        await db
          .insert(appSettings)
          .values({ key: ZAKAT_SPOT_CACHE_KEY, value: payload })
          .onConflictDoUpdate({ target: appSettings.key, set: { value: payload } });
      } catch {}
    }

    // Optional crypto symbol spot lookup (strictly validated alphanumeric tickers, max 30)
    const rawCrypto = typeof req.query.crypto === 'string' ? req.query.crypto : '';
    const cryptoSymbols = Array.from(
      new Set(
        rawCrypto
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9]{2,10}$/.test(s))
      )
    ).slice(0, 30);

    const cryptoPrices: Record<string, number> = {};
    const missingCryptoSymbols: string[] = [];
    if (cryptoSymbols.length > 0) {
      await Promise.all(
        cryptoSymbols.map(async (sym) => {
          const cached = zakatCryptoCache.get(sym);
          if (!allowForce && cached && now - cached.fetchedAtMs < CRYPTO_CACHE_TTL_MS) {
            cryptoPrices[sym] = cached.priceUsd;
            return;
          }
          const freshPrice = await fetchLiveCryptoSpotCoalesced(sym);
          if (freshPrice !== null) {
            setZakatCryptoCacheEntry(sym, freshPrice, now);
            cryptoPrices[sym] = freshPrice;
          } else if (cached) {
            cryptoPrices[sym] = cached.priceUsd;
          } else {
            missingCryptoSymbols.push(sym);
          }
        })
      );
    }

    res.json({
      goldPerGram: zakatMetalsCache?.goldPerGram ?? 95.0,
      silverPerGram: zakatMetalsCache?.silverPerGram ?? 1.1,
      source: zakatMetalsCache?.source ?? 'fallback',
      updatedAt: zakatMetalsCache?.updatedAt ?? null,
      stale: metalsStale || !zakatMetalsCache || fxStale,
      fxStale,
      fxRates: zakatFxCache?.rates ?? { USD: 1 },
      cryptoPrices,
      missingCryptoSymbols: missingCryptoSymbols.sort(),
    });
  } catch (error: any) {
    res.status(500).json({ error: safeClientError(error, 'Failed to fetch Zakat spot prices') });
  }
});

app.get('/api/health', async (_req, res) => {
  const [dbOk, lastSyncRun] = await Promise.all([
    checkDatabaseHealth(),
    getLastSyncRun(),
  ]);
  if (!dbOk) {
    return res.status(503).json({
      ok: false,
      db: 'error',
      status: systemUpdateState.status,
      uptimeSeconds: Math.floor(process.uptime()),
      lastSyncRun,
    });
  }
  return res.json({
    ok: true,
    db: 'ok',
    status: systemUpdateState.status,
    uptimeSeconds: Math.floor(process.uptime()),
    lastSyncRun,
  });
});

app.get('/api/system/update-status', (_req, res) => {
  res.json({
    ...systemUpdateState,
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.post('/api/system/check-updates', systemLimiter, async (_req, res) => {
  const state = await checkForUpdates();
  res.json({
    ...state,
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.post('/api/system/apply-update', systemLimiter, async (_req, res) => {
  const result = await applyUpdateAndRestart();
  res.status(result.started ? 202 : 400).json({
    ...result,
    state: systemUpdateState,
  });
});

app.post('/api/system/webhook', systemLimiter, async (req, res) => {
  // Fail-closed: webhook is permanently disabled unless WEBHOOK_SECRET (>= 24 chars) is configured
  const expectedSecret = (process.env.WEBHOOK_SECRET || '').trim();
  if (!expectedSecret || expectedSecret.length < 24 || isPlaceholderSecret(expectedSecret)) {
    return res.status(503).json({
      started: false,
      error: 'Webhook endpoint is disabled. Set a strong WEBHOOK_SECRET (>=24 chars) to enable.',
    });
  }

  const timingSafeEqualDigest = (a: string, b: string): boolean => {
    const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
    const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
    return crypto.timingSafeEqual(ha, hb);
  };

  const rawBody: Buffer = Buffer.isBuffer((req as any).rawBody)
    ? (req as any).rawBody
    : Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');

  const headerSecret = (req.get('x-webhook-secret') || '').trim();
  const authHeader = (req.get('authorization') || '').trim();
  const bearerSecret = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const hubSignature = (req.get('x-hub-signature-256') || '').trim();
  const expectedHubSig = `sha256=${crypto
    .createHmac('sha256', expectedSecret)
    .update(rawBody)
    .digest('hex')}`;

  const isAuthorized =
    (Boolean(headerSecret) && timingSafeEqualDigest(headerSecret, expectedSecret)) ||
    (Boolean(bearerSecret) && timingSafeEqualDigest(bearerSecret, expectedSecret)) ||
    (Boolean(hubSignature) && timingSafeEqualDigest(hubSignature, expectedHubSig));

  if (!isAuthorized) {
    return res.status(401).json({
      started: false,
      error: 'Invalid or missing webhook signature.',
    });
  }

  const targetBranch = systemUpdateState.branch || 'main';
  const pushRef = typeof req.body?.ref === 'string' ? req.body.ref.trim() : '';
  if (pushRef && pushRef !== `refs/heads/${targetBranch}`) {
    return res.json({
      started: false,
      ignored: true,
      reason: `Push ref ${pushRef} does not match tracked branch ${targetBranch}.`,
      state: systemUpdateState,
    });
  }

  if (!autoUpdateEnabled) {
    return res.status(403).json({
      started: false,
      error: 'AUTO_UPDATE_FROM_GIT is disabled.',
      state: systemUpdateState,
    });
  }

  const state = await checkForUpdates();
  if (state.commitsBehind > 0 || req.body?.force === true) {
    const result = await applyUpdateAndRestart();
    return res.status(result.started ? 202 : 400).json({
      ...result,
      state: systemUpdateState,
    });
  }

  return res.json({
    started: false,
    upToDate: true,
    message: 'Already up to date.',
    state,
  });
});

function resolveStaticAsset(filename: string, fallbackFilename?: string): string | null {
  const candidates = [
    path.join(process.cwd(), 'dist', filename),
    path.join(process.cwd(), 'public', filename),
  ];
  if (fallbackFilename) {
    candidates.push(
      path.join(process.cwd(), 'dist', fallbackFilename),
      path.join(process.cwd(), 'public', fallbackFilename)
    );
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

app.get(['/sw.js', '/api/sw.js'], (_req, res) => {
  const distSw = path.join(process.cwd(), 'dist', 'sw.js');
  const pubSw = path.join(process.cwd(), 'public', 'sw.js');
  const targetPath =
    process.env.NODE_ENV === 'production'
      ? (fs.existsSync(distSw) ? distSw : pubSw)
      : (fs.existsSync(pubSw) ? pubSw : distSw);
  if (fs.existsSync(targetPath)) {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(targetPath);
  }
  res.status(404).type('text/plain').send('Service worker not found');
});

app.get(['/registerSW.js', '/api/registerSW.js'], (_req, res) => {
  const distFile = path.join(process.cwd(), 'dist', 'registerSW.js');
  if (fs.existsSync(distFile)) {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(distFile);
  }
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send('// registerSW no-op');
});

app.get(/^\/workbox-[a-zA-Z0-9_-]+\.js$/, (req, res) => {
  const filename = path.basename(req.path);
  const distFile = path.join(process.cwd(), 'dist', filename);
  if (fs.existsSync(distFile)) {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(distFile);
  }
  res.status(404).type('text/plain').send('Workbox script not found');
});

app.get(['/manifest.json', '/manifest.webmanifest', '/api/manifest.json'], (_req, res) => {
  const distManifest = path.join(process.cwd(), 'dist', 'manifest.json');
  const pubManifest = path.join(process.cwd(), 'public', 'manifest.json');
  const manifestPath =
    process.env.NODE_ENV === 'production'
      ? (fs.existsSync(distManifest) ? distManifest : pubManifest)
      : (fs.existsSync(pubManifest) ? pubManifest : distManifest);
  if (fs.existsSync(manifestPath)) {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(manifestPath);
  }
  res.status(404).type('text/plain').send('Manifest not found');
});

app.get('/twa-manifest.json', (_req, res) => {
  const rootTwaPath = path.join(process.cwd(), 'twa-manifest.json');
  const distTwaPath = path.join(process.cwd(), 'dist', 'twa-manifest.json');
  const twaPath = fs.existsSync(rootTwaPath) ? rootTwaPath : distTwaPath;
  if (fs.existsSync(twaPath)) {
    res.setHeader('Content-Type', 'application/json');
    return res.sendFile(twaPath);
  }
  res.status(404).type('text/plain').send('TWA manifest not found');
});

app.get('/screenshots/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!filename || !/^[a-zA-Z0-9._-]+\.png$/i.test(filename)) {
    return res.status(400).type('text/plain').send('Invalid screenshot filename');
  }
  const distShot = path.join(process.cwd(), 'dist', 'screenshots', filename);
  const pubShot = path.join(process.cwd(), 'public', 'screenshots', filename);
  const shotPath = fs.existsSync(distShot) ? distShot : pubShot;
  if (fs.existsSync(shotPath)) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(shotPath);
  }
  res.status(404).type('text/plain').send('Screenshot not found');
});

app.get([
  '/apple-touch-icon.png', '/api/apple-touch-icon.png',
  '/icon.png', '/api/icon.png',
  '/logo.png', '/api/logo.png',
  '/favicon.png', '/api/favicon.png',
  '/favicon.ico', '/api/favicon.ico',
  '/pwa-192x192.png', '/pwa-512x512.png', '/pwa-maskable-192x192.png', '/pwa-maskable-512x512.png'
], (req, res) => {
  const filename = path.basename(req.path);
  const iconPath = resolveStaticAsset(filename, 'pwa-512x512.png');
  if (iconPath) {
    res.setHeader('Content-Type', filename.endsWith('.ico') ? 'image/x-icon' : 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(iconPath);
  }
  res.status(404).type('text/plain').send('Icon not found');
});

app.get(['/icon.svg', '/api/icon.svg', '/logo.svg', '/api/logo.svg', '/favicon.svg', '/api/favicon.svg'], (req, res) => {
  const iconPath = resolveStaticAsset(path.basename(req.path), 'icon.svg');
  if (iconPath) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(iconPath);
  }
  res.status(404).type('text/plain').send('Icon not found');
});

  // Ensure any unmatched /api/* requests return a JSON 404 and NEVER fall through to Vite SPA index.html fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler for /api routes
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('[API Server Error]', err);
    if (res.headersSent || (res as any).__pfResponsePending) {
      return next(err);
    }
    const rawStatus = Number(err?.statusCode ?? err?.status);
    const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
    if (req.path.startsWith('/api') || (req.originalUrl && req.originalUrl.startsWith('/api'))) {
      const fallback =
        status === 400
          ? 'Invalid request payload.'
          : status === 413
            ? 'Request payload too large.'
            : status < 500
              ? 'Request error.'
              : 'Internal Server Error';
      return res.status(status).json({ error: safeClientError(err, fallback) });
    }
    next(err);
  });

  // Vite middleware for development (lazy import so production bundles do not depend on Vite at runtime)
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const assetsPath = path.resolve(distPath, 'assets');

    // Defense-in-depth: never expose compiled server bundles or source maps from static root
    app.use((req, res, next) => {
      const lowerPath = req.path.toLowerCase();
      if (lowerPath.endsWith('.map') || /^\/server\.(c?js|mjs|ts)(\.|$)/i.test(lowerPath)) {
        return res.status(404).send('Not found');
      }
      next();
    });

    // Serve pre-compressed Brotli (.br) / Gzip (.gz) content-hashed /assets with canonical path containment
    app.use('/assets', (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const relPath = req.path.replace(/^\/+/, '');
      if (!relPath || !/\.(js|css|svg)$/i.test(relPath)) {
        return next();
      }
      const fullPath = path.resolve(assetsPath, relPath);
      if (!fullPath.startsWith(assetsPath + path.sep)) {
        return res.status(403).send('Forbidden');
      }

      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const mimeType = relPath.endsWith('.js')
        ? 'application/javascript; charset=utf-8'
        : relPath.endsWith('.css')
          ? 'text/css; charset=utf-8'
          : 'image/svg+xml';

      if (/\bbr\b/i.test(acceptEnc) && fs.existsSync(`${fullPath}.br`)) {
        res.setHeader('Content-Encoding', 'br');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        return res.sendFile(`${fullPath}.br`);
      }
      if (/\bgzip\b/i.test(acceptEnc) && fs.existsSync(`${fullPath}.gz`)) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        return res.sendFile(`${fullPath}.gz`);
      }
      next();
    });

    app.use('/assets', express.static(assetsPath, { maxAge: '1y', immutable: true }));
    app.use(express.static(distPath, { index: false, maxAge: '1h', dotfiles: 'deny' }));

    app.get('*', (req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Vary', 'Accept-Encoding');
      if (/\bbr\b/i.test(acceptEnc) && fs.existsSync(`${indexFile}.br`)) {
        res.setHeader('Content-Encoding', 'br');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.sendFile(`${indexFile}.br`);
      }
      if (/\bgzip\b/i.test(acceptEnc) && fs.existsSync(`${indexFile}.gz`)) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.sendFile(`${indexFile}.gz`);
      }
      res.sendFile(indexFile);
    });
  }

  let startupBackfillTimer: NodeJS.Timeout | null = null;
  activeHttpServer = app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);

    // One-time automatic 18-month historical backfill for connected SimpleFIN instances
    startupBackfillTimer = setTimeout(async () => {
      try {
        const done = await db
          .select()
          .from(appSettings)
          .where(eq(appSettings.key, 'simplefin_18m_backfill_completed_at'))
          .limit(1);
        if (done.length > 0 && done[0].value) return;

        const accessUrl = await getStoredSimpleFinAccessUrl();
        if (!accessUrl || !accessUrl.startsWith('http')) return;

        console.log('[SimpleFIN Backfill] Running one-time automatic 18-month historical pull...');
        await runSimpleFinHistoricalBackfill(accessUrl, SIMPLEFIN_DEFAULT_BACKFILL_MONTHS);
      } catch (err: any) {
        console.warn('[SimpleFIN Backfill] Automatic startup 18-month backfill notice:', err?.message || err);
      }
    }, 8000);
    startupBackfillTimer.unref();
  });

  // Graceful shutdown: stop accepting connections, flush SQLite WAL, and exit cleanly
  let isShuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[Shutdown] Received ${signal}. Closing HTTP server and checkpointing SQLite...`);

    if (startupBackfillTimer) clearTimeout(startupBackfillTimer);
    clearInterval(hourlySyncTimer);
    if (autoUpdateInitialTimer) clearTimeout(autoUpdateInitialTimer);
    if (autoUpdatePollTimer) clearInterval(autoUpdatePollTimer);

    const forceExitTimer = setTimeout(() => {
      console.warn('[Shutdown] Timed out waiting for graceful shutdown; exiting.');
      process.exit(1);
    }, 8000);
    forceExitTimer.unref();

    const finish = async () => {
      try {
        await checkpointDatabase();
      } catch (err) {
        console.warn('[Shutdown] SQLite checkpoint error:', err);
      } finally {
        clearTimeout(forceExitTimer);
        process.exit(0);
      }
    };

    if (activeHttpServer && typeof activeHttpServer.close === 'function') {
      activeHttpServer.close(() => {
        void finish();
      });
    } else {
      void finish();
    }
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[Fatal Startup Error] Server failed to start:', err);
  process.exit(1);
});

