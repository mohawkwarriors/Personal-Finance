import crypto from 'crypto';
import net from 'net';
import type { Express, Request, Response, NextFunction } from 'express';
import { eq, lt } from 'drizzle-orm';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticatorTransportFuture,
} from '@simplewebauthn/server';
import { db } from '../db';
import { authSessions, webauthnCredentials } from '../db/schema';
import {
  createRateLimiter,
  getEncryptionKeyStatus,
  isLoopbackAddress,
  isPlaceholderSecret,
} from './security';
import { recordAuditEvent } from './audit';

const SESSION_COOKIE_NAME = 'pf_session';
const CSRF_COOKIE_NAME = 'pf_csrf';
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_PENDING_CHALLENGES = 200;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

// Static PWA asset aliases under /api that must remain reachable on the lock screen
const PUBLIC_API_EXACT_PATHS = new Set([
  '/health',
  '/auth/status',
  '/auth/login',
  '/auth/passkeys/login/options',
  '/auth/passkeys/login/verify',
  '/system/webhook',
  '/sw.js',
  '/registerSW.js',
  '/manifest.json',
  '/apple-touch-icon.png',
  '/icon.png',
  '/logo.png',
  '/favicon.png',
  '/favicon.ico',
  '/icon.svg',
  '/logo.svg',
  '/favicon.svg',
]);

interface PendingChallenge {
  challenge: string;
  rpID: string;
  origin: string;
  expiresAt: number;
  sessionTokenHash?: string;
}

const pendingRegisterChallenges = new Map<string, PendingChallenge>();
const pendingLoginChallenges = new Map<string, PendingChallenge>();

function setPendingChallenge(
  map: Map<string, PendingChallenge>,
  key: string,
  value: PendingChallenge
) {
  const now = Date.now();
  if (map.size >= MAX_PENDING_CHALLENGES) {
    for (const [k, v] of map.entries()) {
      if (v.expiresAt <= now) map.delete(k);
      if (map.size < MAX_PENDING_CHALLENGES) break;
    }
    while (map.size >= MAX_PENDING_CHALLENGES) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

const challengeSweeper = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of pendingRegisterChallenges.entries()) {
    if (v.expiresAt <= now) pendingRegisterChallenges.delete(k);
  }
  for (const [k, v] of pendingLoginChallenges.entries()) {
    if (v.expiresAt <= now) pendingLoginChallenges.delete(k);
  }
}, 60_000);
challengeSweeper.unref();

// In-memory scrypt digest for plaintext APP_MASTER_PASSWORD (computed lazily on first check)
let cachedPlaintextPasswordRaw: string | null = null;
let cachedPlaintextSalt: Buffer | null = null;
let cachedPlaintextDigest: Buffer | null = null;

function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey);
    });
  });
}

/**
 * Strictly parses an `APP_MASTER_PASSWORD_HASH` value in `scrypt:<salt_hex>:<hash_hex>`
 * (or legacy `scrypt$<salt_hex>$<hash_hex>`) format.
 * Enforces even-length hex with salt >= 16 hex chars (>= 8B) and hash >= 64 hex chars (>= 32B)
 * so empty/short buffers can never trigger a zero-length timingSafeEqual bypass.
 */
export function parseScryptPasswordHash(raw: string | undefined | null): {
  salt: Buffer;
  expected: Buffer;
} | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const match =
    /^scrypt:([0-9a-f]+):([0-9a-f]+)$/i.exec(trimmed) ||
    /^scrypt\$([0-9a-f]+)\$([0-9a-f]+)$/i.exec(trimmed);
  if (!match) return null;

  const [, saltHex, hashHex] = match;
  if (
    saltHex.length < 16 ||
    saltHex.length > 256 ||
    saltHex.length % 2 !== 0 ||
    hashHex.length < 64 ||
    hashHex.length > 256 ||
    hashHex.length % 2 !== 0
  ) {
    return null;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (
    salt.length < 8 ||
    expected.length < 32 ||
    salt.length * 2 !== saltHex.length ||
    expected.length * 2 !== hashHex.length
  ) {
    return null;
  }

  return { salt, expected };
}

function getSessionTtlMs(): number {
  const rawHours = Number(process.env.SESSION_TTL_HOURS || 12);
  const clampedHours = Number.isFinite(rawHours) ? Math.min(720, Math.max(1, rawHours)) : 12;
  return clampedHours * 60 * 60 * 1000;
}

export function isMasterPasswordConfigured(): boolean {
  if (parseScryptPasswordHash(process.env.APP_MASTER_PASSWORD_HASH)) return true;
  const plain = (process.env.APP_MASTER_PASSWORD || '').trim();
  return Boolean(plain && !isPlaceholderSecret(plain) && plain.length >= 8);
}

export function isAuthEnforced(): boolean {
  if (isMasterPasswordConfigured()) return true;
  if (process.env.NODE_ENV === 'production') {
    return process.env.ALLOW_UNAUTHENTICATED_LOCALHOST_ONLY !== 'true';
  }
  return false;
}

export function isAuthSetupRequired(): boolean {
  return process.env.NODE_ENV === 'production' && isAuthEnforced() && !isMasterPasswordConfigured();
}

export function verifyMasterPassword(candidate: string): boolean {
  if (typeof candidate !== 'string' || !candidate) return false;

  const rawPreHashed = (process.env.APP_MASTER_PASSWORD_HASH || '').trim();
  if (rawPreHashed) {
    const parsed = parseScryptPasswordHash(rawPreHashed);
    if (!parsed) return false;
    const actual = crypto.scryptSync(candidate, parsed.salt, parsed.expected.length, SCRYPT_PARAMS);
    return actual.length === parsed.expected.length && crypto.timingSafeEqual(actual, parsed.expected);
  }

  const configured = (process.env.APP_MASTER_PASSWORD || '').trim();
  if (!configured || isPlaceholderSecret(configured) || configured.length < 8) return false;

  if (cachedPlaintextPasswordRaw !== configured || !cachedPlaintextSalt || !cachedPlaintextDigest) {
    cachedPlaintextSalt = crypto.randomBytes(16);
    cachedPlaintextDigest = crypto.scryptSync(configured, cachedPlaintextSalt, 32, SCRYPT_PARAMS);
    cachedPlaintextPasswordRaw = configured;
  }

  const actual = crypto.scryptSync(candidate, cachedPlaintextSalt, 32, SCRYPT_PARAMS);
  return crypto.timingSafeEqual(actual, cachedPlaintextDigest);
}

export async function verifyMasterPasswordAsync(candidate: string): Promise<boolean> {
  if (typeof candidate !== 'string' || !candidate) return false;

  const rawPreHashed = (process.env.APP_MASTER_PASSWORD_HASH || '').trim();
  if (rawPreHashed) {
    const parsed = parseScryptPasswordHash(rawPreHashed);
    if (!parsed) return false;
    const actual = await scryptAsync(candidate, parsed.salt, parsed.expected.length);
    return actual.length === parsed.expected.length && crypto.timingSafeEqual(actual, parsed.expected);
  }

  const configured = (process.env.APP_MASTER_PASSWORD || '').trim();
  if (!configured || isPlaceholderSecret(configured) || configured.length < 8) return false;

  if (cachedPlaintextPasswordRaw !== configured || !cachedPlaintextSalt || !cachedPlaintextDigest) {
    const salt = crypto.randomBytes(16);
    const digest = await scryptAsync(configured, salt, 32);
    cachedPlaintextSalt = salt;
    cachedPlaintextDigest = digest;
    cachedPlaintextPasswordRaw = configured;
  }

  const actual = await scryptAsync(candidate, cachedPlaintextSalt, 32);
  return crypto.timingSafeEqual(actual, cachedPlaintextDigest);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isFromLoopbackProxy(req: Request): boolean {
  return isLoopbackAddress(req.socket?.remoteAddress);
}

function getTrustedHostHeader(req: Request): string {
  const raw = isFromLoopbackProxy(req)
    ? req.get('x-forwarded-host') || req.get('host') || ''
    : req.get('host') || '';
  return String(raw).split(',')[0].trim();
}

function getConfiguredAppUrl(): URL | null {
  const raw = (process.env.APP_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed;
    }
  } catch {}
  return null;
}

function isRequestHttps(req: Request): boolean {
  if (req.secure) return true;
  if (!isFromLoopbackProxy(req)) return false;
  const xfProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return xfProto === 'https';
}

function buildCookieHeader(
  name: string,
  value: string,
  opts: { httpOnly: boolean; secure: boolean; maxAgeSec: number; sameSite?: 'Strict' | 'Lax' }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `SameSite=${opts.sameSite || 'Strict'}`,
    `Max-Age=${Math.max(0, Math.floor(opts.maxAgeSec))}`,
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function setAuthCookies(req: Request, res: Response, rawToken: string, csrfToken: string, ttlMs: number) {
  const secure = isRequestHttps(req);
  const maxAgeSec = Math.floor(ttlMs / 1000);
  res.setHeader('Set-Cookie', [
    buildCookieHeader(SESSION_COOKIE_NAME, rawToken, { httpOnly: true, secure, maxAgeSec, sameSite: 'Strict' }),
    buildCookieHeader(CSRF_COOKIE_NAME, csrfToken, { httpOnly: false, secure, maxAgeSec, sameSite: 'Strict' }),
  ]);
}

function clearAuthCookies(req: Request, res: Response) {
  const secure = isRequestHttps(req);
  res.setHeader('Set-Cookie', [
    buildCookieHeader(SESSION_COOKIE_NAME, '', { httpOnly: true, secure, maxAgeSec: 0, sameSite: 'Strict' }),
    buildCookieHeader(CSRF_COOKIE_NAME, '', { httpOnly: false, secure, maxAgeSec: 0, sameSite: 'Strict' }),
  ]);
}

function getAllowedTailscaleUsers(): Set<string> {
  const raw = (process.env.ALLOWED_TAILSCALE_USERS || '').trim();
  const set = new Set<string>();
  if (!raw) return set;
  for (const part of raw.split(',')) {
    const clean = part.trim().toLowerCase();
    if (clean) set.add(clean);
  }
  return set;
}

export function getTailscaleUser(req: Request): string | null {
  if (!isFromLoopbackProxy(req)) return null;
  const header = (req.get('tailscale-user-login') || '').trim().toLowerCase();
  return header || null;
}

export function checkTailscaleUserAllowed(req: Request): { allowed: boolean; user: string | null; reason?: string } {
  const user = getTailscaleUser(req);
  const allowedUsers = getAllowedTailscaleUsers();
  const requireTailscaleHeader = process.env.REQUIRE_TAILSCALE_USER === 'true';

  if (requireTailscaleHeader && !user) {
    return { allowed: false, user: null, reason: 'Access requires Tailscale Serve authentication.' };
  }
  if (allowedUsers.size > 0) {
    if (user && !allowedUsers.has(user)) {
      return { allowed: false, user, reason: 'This Tailscale user is not authorized to access Personal Finance.' };
    }
    if (!user && (requireTailscaleHeader || isAuthEnforced())) {
      return {
        allowed: false,
        user: null,
        reason: 'Access requires an authorized Tailscale Serve login.',
      };
    }
  }
  return { allowed: true, user };
}

function parseHostnameFromHostHeader(hostHeader: string): string {
  const trimmed = hostHeader.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[')) {
    const closeIdx = trimmed.indexOf(']');
    return closeIdx > 0 ? trimmed.slice(1, closeIdx).toLowerCase() : '';
  }
  return trimmed.replace(/:\d+$/, '').toLowerCase();
}

function resolveWebAuthnContext(req: Request): {
  supported: boolean;
  rpID: string;
  origin: string;
  reason?: string;
} {
  const configuredRpId = (process.env.WEBAUTHN_RP_ID || '').trim().toLowerCase();
  const configuredAppUrl = getConfiguredAppUrl();
  const rawHostHeader = getTrustedHostHeader(req);
  const requestHostname = parseHostnameFromHostHeader(rawHostHeader);
  const appUrlHostname = configuredAppUrl ? configuredAppUrl.hostname.toLowerCase() : '';
  const hostname = configuredRpId || appUrlHostname || requestHostname;

  if (!hostname || net.isIP(hostname) !== 0) {
    return {
      supported: false,
      rpID: hostname || '',
      origin: '',
      reason:
        'Biometric passkeys require an HTTPS hostname (like https://personal-finance.<your-tailnet>.ts.net) or localhost — bare IP addresses are blocked by browser WebAuthn security rules.',
    };
  }

  const appUrlMatchesRp = Boolean(configuredAppUrl && appUrlHostname === hostname);
  const https = isRequestHttps(req) || Boolean(appUrlMatchesRp && configuredAppUrl?.protocol === 'https:');
  const isLocalhost = hostname === 'localhost' || hostname.endsWith('.localhost');
  if (!https && !isLocalhost) {
    return {
      supported: false,
      rpID: hostname,
      origin: '',
      reason: 'Biometric passkeys require HTTPS (Tailscale Serve).',
    };
  }

  const protocol = https ? 'https' : 'http';
  let origin =
    appUrlMatchesRp && configuredAppUrl
      ? configuredAppUrl.origin
      : `${protocol}://${rawHostHeader || hostname}`;

  const reqOriginHeader = (req.get('origin') || '').trim();
  if (reqOriginHeader && !appUrlMatchesRp) {
    try {
      const parsedOrigin = new URL(reqOriginHeader);
      if (
        parsedOrigin.hostname.toLowerCase() === hostname &&
        parsedOrigin.protocol === `${protocol}:`
      ) {
        origin = parsedOrigin.origin;
      }
    } catch {}
  }

  return { supported: true, rpID: hostname, origin };
}

function parseStoredTransports(raw: string | null | undefined): AuthenticatorTransportFuture[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (t): t is AuthenticatorTransportFuture => typeof t === 'string' && t.length > 0
      );
      return valid.length > 0 ? valid : undefined;
    }
  } catch {}
  return undefined;
}

function defaultDeviceNameFromUa(uaRaw: string | undefined): string {
  const ua = uaRaw || '';
  if (/iPhone/i.test(ua)) return 'iPhone Face ID / Touch ID';
  if (/iPad/i.test(ua)) return 'iPad Biometrics';
  if (/Android/i.test(ua)) return 'Android Biometrics';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac Touch ID';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  if (/Linux/i.test(ua)) return 'Linux Passkey';
  return 'Personal Device Passkey';
}

async function createSession(req: Request, res: Response, authMethod: 'password' | 'passkey') {
  const now = Date.now();
  const ttlMs = getSessionTtlMs();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const userAgent = String(req.get('user-agent') || '').slice(0, 200);
  const tailscaleUser = getTailscaleUser(req);

  await db.insert(authSessions).values({
    tokenHash,
    csrfToken,
    authMethod,
    userAgent,
    tailscaleUser,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + ttlMs,
  });

  // Clean up expired sessions opportunistically
  db.delete(authSessions).where(lt(authSessions.expiresAt, now)).catch(() => {});

  setAuthCookies(req, res, rawToken, csrfToken, ttlMs);
  return { tokenHash, csrfToken, expiresAt: now + ttlMs };
}

async function resolveActiveSession(req: Request, res?: Response) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = sha256Hex(rawToken);
  const rows = await db.select().from(authSessions).where(eq(authSessions.tokenHash, tokenHash)).limit(1);
  if (rows.length === 0) return null;

  const session = rows[0];
  const now = Date.now();
  if (session.expiresAt <= now) {
    await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash)).catch(() => {});
    return null;
  }

  // Sliding refresh if > 5 minutes since last seen (extend both DB expiry and browser cookies)
  if (now - session.lastSeenAt > 5 * 60 * 1000) {
    const ttlMs = getSessionTtlMs();
    const nextExpires = now + ttlMs;
    session.lastSeenAt = now;
    session.expiresAt = nextExpires;
    db.update(authSessions)
      .set({ lastSeenAt: now, expiresAt: nextExpires })
      .where(eq(authSessions.tokenHash, tokenHash))
      .catch(() => {});
    if (res && !res.headersSent) {
      setAuthCookies(req, res, rawToken, session.csrfToken, ttlMs);
    }
  }

  return session;
}

function validateSameOriginRequest(req: Request): boolean {
  const secFetchSite = (req.get('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const origin = (req.get('origin') || '').trim();
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const reqHost = getTrustedHostHeader(req).toLowerCase();
      if (reqHost && parsedOrigin.host.toLowerCase() !== reqHost) {
        const parsedApp = getConfiguredAppUrl();
        if (!parsedApp) return false;
        if (parsedOrigin.origin.toLowerCase() !== parsedApp.origin.toLowerCase()) {
          return false;
        }
      }
    } catch {
      return false;
    }
  }
  return true;
}

export function registerAuthMiddlewareAndRoutes(app: Express) {
  const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    keyPrefix: 'auth-login',
    message: 'Too many unlock attempts. Please wait a few minutes and try again.',
  });

  // Global Tailscale allowlist + Origin/CSRF + Session Auth gate for /api/*
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const normalizedPath = req.path.toLowerCase();

      // 1. Tailscale identity allowlist check (applies even before auth endpoints, except health/webhook)
      if (normalizedPath !== '/health' && normalizedPath !== '/system/webhook') {
        const tsCheck = checkTailscaleUserAllowed(req);
        if (!tsCheck.allowed) {
          return res.status(403).json({ error: tsCheck.reason || 'Forbidden' });
        }
      }

      // 2. Origin / Sec-Fetch-Site CSRF protection on ALL mutating requests (except external HMAC webhook)
      const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
      if (isMutating && normalizedPath !== '/system/webhook') {
        if (!validateSameOriginRequest(req)) {
          return res.status(403).json({ error: 'Cross-site request blocked.' });
        }
      }

      // 3. Public exemptions (health, auth bootstrap/login, webhook, static PWA icon/manifest aliases)
      if (PUBLIC_API_EXACT_PATHS.has(normalizedPath)) {
        return next();
      }

      // 4. If auth is not enforced (local dev without APP_MASTER_PASSWORD), continue
      if (!isAuthEnforced()) {
        return next();
      }

      // 5. Fail-closed in production when APP_MASTER_PASSWORD is missing or placeholder
      if (isAuthSetupRequired()) {
        return res.status(503).json({
          error: 'Security setup required: set APP_MASTER_PASSWORD in your NAS environment to unlock Personal Finance.',
          setupRequired: true,
        });
      }

      // 6. Verify active session cookie (and slide cookie expiry forward on active usage)
      const session = await resolveActiveSession(req, res);
      if (!session) {
        return res.status(401).json({ error: 'Authentication required.', authRequired: true });
      }

      // 7. Enforce CSRF token header on all authenticated mutating requests
      if (isMutating) {
        const headerCsrf = (req.get('x-csrf-token') || '').trim();
        if (!headerCsrf || !timingSafeEqualStrings(headerCsrf, session.csrfToken)) {
          return res.status(403).json({ error: 'Invalid or missing CSRF token. Reload and try again.' });
        }
      }

      (req as any).authSession = session;
      return next();
    } catch (err) {
      console.error('[Auth Middleware Error]', err);
      return res.status(500).json({ error: 'Authentication check failed.' });
    }
  });

  // --- Auth Status ---
  app.get('/api/auth/status', async (req, res) => {
    try {
      const authRequired = isAuthEnforced();
      const setupRequired = isAuthSetupRequired();
      const configured = isMasterPasswordConfigured();
      const tailscaleUser = getTailscaleUser(req);
      const encryptionStatus = getEncryptionKeyStatus();
      const webauthnCtx = resolveWebAuthnContext(req);
      const passkeys = await db.select({ id: webauthnCredentials.id }).from(webauthnCredentials);

      if (!authRequired) {
        return res.json({
          authRequired: false,
          configured,
          setupRequired: false,
          authenticated: true,
          authMethod: 'dev-open',
          passkeyCount: passkeys.length,
          passkeySupportedOrigin: webauthnCtx.supported,
          passkeyUnsupportedReason: webauthnCtx.reason || null,
          tailscaleUser,
          encryptionConfigured: encryptionStatus.configured,
          csrfToken: null,
        });
      }

      const session = setupRequired ? null : await resolveActiveSession(req, res);
      return res.json({
        authRequired: true,
        configured,
        setupRequired,
        authenticated: Boolean(session),
        authMethod: session?.authMethod || null,
        sessionExpiresAt: session?.expiresAt || null,
        passkeyCount: passkeys.length,
        passkeySupportedOrigin: webauthnCtx.supported,
        passkeyUnsupportedReason: webauthnCtx.reason || null,
        tailscaleUser,
        encryptionConfigured: encryptionStatus.configured,
        csrfToken: session?.csrfToken || null,
      });
    } catch (err) {
      console.error('[Auth Status Error]', err);
      return res.status(500).json({ error: 'Unable to read authentication status.' });
    }
  });

  // --- Master Password Login ---
  app.post('/api/auth/login', loginLimiter, async (req, res) => {
    try {
      if (isAuthSetupRequired()) {
        return res.status(503).json({
          error: 'APP_MASTER_PASSWORD is not configured in the server environment.',
          setupRequired: true,
        });
      }
      if (!isAuthEnforced()) {
        return res.json({ authenticated: true, authMethod: 'dev-open' });
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!(await verifyMasterPasswordAsync(password))) {
        void recordAuditEvent('auth.login.failure', req, { method: 'password' });
        return res.status(401).json({ error: 'Incorrect master password.' });
      }

      const session = await createSession(req, res, 'password');
      void recordAuditEvent('auth.login.success', req, { method: 'password' });
      return res.json({
        authenticated: true,
        authMethod: 'password',
        csrfToken: session.csrfToken,
        sessionExpiresAt: session.expiresAt,
      });
    } catch (err) {
      console.error('[Auth Login Error]', err);
      return res.status(500).json({ error: 'Login failed.' });
    }
  });

  // --- Logout / Lock App ---
  app.post('/api/auth/logout', async (req, res) => {
    try {
      const session = (req as any).authSession || (await resolveActiveSession(req));
      if (session?.tokenHash) {
        await db.delete(authSessions).where(eq(authSessions.tokenHash, session.tokenHash));
      }
      void recordAuditEvent('auth.logout', req);
      clearAuthCookies(req, res);
      return res.json({ success: true, authenticated: false });
    } catch (err) {
      console.error('[Auth Logout Error]', err);
      clearAuthCookies(req, res);
      return res.status(500).json({ error: 'Failed to lock session.' });
    }
  });

  app.post('/api/auth/logout-all', async (req, res) => {
    try {
      await db.delete(authSessions);
      void recordAuditEvent('auth.logout_all', req);
      clearAuthCookies(req, res);
      return res.json({ success: true, authenticated: false });
    } catch (err) {
      console.error('[Auth Logout All Error]', err);
      return res.status(500).json({ error: 'Failed to revoke all sessions.' });
    }
  });

  // --- Biometric Passkey (WebAuthn) Registration (Authenticated) ---
  app.post('/api/auth/passkeys/register/options', async (req, res) => {
    try {
      const ctx = resolveWebAuthnContext(req);
      if (!ctx.supported) {
        return res.status(400).json({ error: ctx.reason || 'WebAuthn is not supported on this origin.' });
      }

      const existingCreds = await db.select().from(webauthnCredentials);
      const userLabel = getTailscaleUser(req) || 'owner@personal-finance';
      const options = await generateRegistrationOptions({
        rpName: 'Personal Finance',
        rpID: ctx.rpID,
        userName: userLabel,
        userDisplayName: 'Personal Finance Owner',
        attestationType: 'none',
        excludeCredentials: existingCreds.map((c) => ({
          id: c.id,
          transports: parseStoredTransports(c.transports),
        })),
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'preferred',
          userVerification: 'required',
        },
      });

      const challengeId = crypto.randomBytes(24).toString('hex');
      const session = (req as any).authSession;
      setPendingChallenge(pendingRegisterChallenges, challengeId, {
        challenge: options.challenge,
        rpID: ctx.rpID,
        origin: ctx.origin,
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
        sessionTokenHash: session?.tokenHash,
      });

      return res.json({ challengeId, options });
    } catch (err) {
      console.error('[WebAuthn Register Options Error]', err);
      return res.status(500).json({ error: 'Failed to start biometric passkey registration.' });
    }
  });

  app.post('/api/auth/passkeys/register/verify', async (req, res) => {
    try {
      const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
      const response = req.body?.response;
      const requestedName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 64) : '';

      const pending = pendingRegisterChallenges.get(challengeId);
      pendingRegisterChallenges.delete(challengeId); // Single-use challenge

      if (!pending || pending.expiresAt <= Date.now()) {
        return res.status(400).json({ error: 'Registration challenge expired. Please try again.' });
      }

      const session = (req as any).authSession;
      if (pending.sessionTokenHash && pending.sessionTokenHash !== session?.tokenHash) {
        return res.status(403).json({ error: 'Session mismatch for passkey registration.' });
      }

      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: pending.challenge,
        expectedOrigin: pending.origin,
        expectedRPID: pending.rpID,
        requireUserVerification: true,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return res.status(400).json({ error: 'Biometric verification failed.' });
      }

      const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
      const now = Date.now();
      const deviceName = requestedName || defaultDeviceNameFromUa(req.get('user-agent'));
      const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');
      const transportsJson = Array.isArray(credential.transports)
        ? JSON.stringify(credential.transports)
        : null;

      await db
        .insert(webauthnCredentials)
        .values({
          id: credential.id,
          publicKey: publicKeyB64,
          counter: credential.counter,
          transports: transportsJson,
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp ? 1 : 0,
          name: deviceName,
          createdAt: now,
          lastUsedAt: now,
        })
        .onConflictDoUpdate({
          target: webauthnCredentials.id,
          set: {
            publicKey: publicKeyB64,
            counter: credential.counter,
            transports: transportsJson,
            deviceType: credentialDeviceType,
            backedUp: credentialBackedUp ? 1 : 0,
            name: deviceName,
            lastUsedAt: now,
          },
        });

      void recordAuditEvent('passkey.register', req, { deviceName, deviceType: credentialDeviceType });
      return res.json({
        verified: true,
        passkey: {
          id: credential.id,
          name: deviceName,
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp,
          createdAt: now,
          lastUsedAt: now,
        },
      });
    } catch (err) {
      console.error('[WebAuthn Register Verify Error]', err);
      return res.status(400).json({ error: 'Could not verify biometric passkey registration.' });
    }
  });

  // --- Biometric Passkey (WebAuthn) Unlock / Login (Public, Rate-Limited) ---
  app.post('/api/auth/passkeys/login/options', loginLimiter, async (req, res) => {
    try {
      if (isAuthSetupRequired()) {
        return res.status(503).json({
          error: 'APP_MASTER_PASSWORD is not configured in the server environment.',
          setupRequired: true,
        });
      }

      const ctx = resolveWebAuthnContext(req);
      if (!ctx.supported) {
        return res.status(400).json({ error: ctx.reason || 'WebAuthn is not supported on this origin.' });
      }

      const creds = await db.select().from(webauthnCredentials);
      if (creds.length === 0) {
        return res.status(400).json({ error: 'No biometric passkeys are registered yet. Unlock with your master password first.' });
      }

      const options = await generateAuthenticationOptions({
        rpID: ctx.rpID,
        userVerification: 'required',
        allowCredentials: creds.map((c) => ({
          id: c.id,
          transports: parseStoredTransports(c.transports),
        })),
      });

      const challengeId = crypto.randomBytes(24).toString('hex');
      setPendingChallenge(pendingLoginChallenges, challengeId, {
        challenge: options.challenge,
        rpID: ctx.rpID,
        origin: ctx.origin,
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
      });

      return res.json({ challengeId, options });
    } catch (err) {
      console.error('[WebAuthn Login Options Error]', err);
      return res.status(500).json({ error: 'Failed to start biometric unlock.' });
    }
  });

  app.post('/api/auth/passkeys/login/verify', loginLimiter, async (req, res) => {
    try {
      const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
      const response = req.body?.response;

      const pending = pendingLoginChallenges.get(challengeId);
      pendingLoginChallenges.delete(challengeId); // Single-use challenge

      if (!pending || pending.expiresAt <= Date.now()) {
        return res.status(400).json({ error: 'Biometric prompt expired. Please try again.' });
      }

      const credId = typeof response?.id === 'string' ? response.id : '';
      if (!credId) {
        return res.status(400).json({ error: 'Invalid biometric response.' });
      }

      const rows = await db
        .select()
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.id, credId))
        .limit(1);
      if (rows.length === 0) {
        return res.status(401).json({ error: 'Unrecognized passkey.' });
      }

      const stored = rows[0];
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: pending.challenge,
        expectedOrigin: pending.origin,
        expectedRPID: pending.rpID,
        requireUserVerification: true,
        credential: {
          id: stored.id,
          publicKey: new Uint8Array(Buffer.from(stored.publicKey, 'base64url')),
          counter: stored.counter,
          transports: parseStoredTransports(stored.transports),
        },
      });

      if (!verification.verified) {
        void recordAuditEvent('passkey.login.failure', req, { credentialId: stored.id });
        return res.status(401).json({ error: 'Biometric verification failed.' });
      }

      const now = Date.now();
      await db
        .update(webauthnCredentials)
        .set({
          counter: verification.authenticationInfo.newCounter,
          lastUsedAt: now,
        })
        .where(eq(webauthnCredentials.id, stored.id));

      const session = await createSession(req, res, 'passkey');
      void recordAuditEvent('passkey.login.success', req, { credentialId: stored.id, name: stored.name });
      return res.json({
        authenticated: true,
        authMethod: 'passkey',
        csrfToken: session.csrfToken,
        sessionExpiresAt: session.expiresAt,
      });
    } catch (err) {
      console.error('[WebAuthn Login Verify Error]', err);
      void recordAuditEvent('passkey.login.failure', req, { reason: 'verify_exception' });
      return res.status(401).json({ error: 'Biometric authentication failed.' });
    }
  });

  // --- Passkey Management (Authenticated) ---
  app.get('/api/auth/passkeys', async (_req, res) => {
    try {
      const creds = await db.select().from(webauthnCredentials);
      return res.json({
        passkeys: creds.map((c) => ({
          id: c.id,
          name: c.name,
          deviceType: c.deviceType,
          backedUp: Boolean(c.backedUp),
          createdAt: c.createdAt,
          lastUsedAt: c.lastUsedAt,
        })),
      });
    } catch (err) {
      console.error('[WebAuthn List Error]', err);
      return res.status(500).json({ error: 'Unable to load passkeys.' });
    }
  });

  app.delete('/api/auth/passkeys/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) return res.status(400).json({ error: 'Passkey ID is required.' });
      await db.delete(webauthnCredentials).where(eq(webauthnCredentials.id, id));
      void recordAuditEvent('passkey.revoke', req, { credentialId: id });
      return res.json({ success: true });
    } catch (err) {
      console.error('[WebAuthn Delete Error]', err);
      return res.status(500).json({ error: 'Unable to revoke passkey.' });
    }
  });
}
