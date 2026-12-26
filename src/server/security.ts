import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import net from 'net';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

const PLACEHOLDER_SECRETS = new Set([
  'my_secure_nas_passphrase_here',
  'choose_a_strong_password_here',
  'your_secure_passphrase',
  'changeme',
  'change-me',
  'password',
  'secret',
  'ghp_yourPersonalAccessTokenHere',
  'tskey-auth-yourKeyHere',
  'tskey-auth-PASTE_YOUR_KEY_HERE',
]);

const SECRET_PREFIX = 'enc:v1:';
const BACKUP_MAGIC = Buffer.from('PFENC01\0', 'ascii'); // 8 bytes
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;
const MAX_BACKUP_FILES = 30;

const DEFAULT_SIMPLEFIN_ALLOWED_HOSTS = [
  'bridge.simplefin.org',
  'beta-bridge.simplefin.org',
];

export function isPlaceholderSecret(value: string | undefined | null): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  if (PLACEHOLDER_SECRETS.has(trimmed)) return true;
  if (/^(your_|my_|paste_|replace_|example_)/i.test(trimmed)) return true;
  return false;
}

export function getConfiguredEncryptionPassphrase(): string | null {
  const raw = (process.env.DATABASE_ENCRYPTION_KEY || '').trim();
  if (!raw || isPlaceholderSecret(raw)) return null;
  if (raw.length < 16) return null;
  return raw;
}

export function getEncryptionKeyStatus(): {
  configured: boolean;
  reason: string | null;
} {
  const raw = (process.env.DATABASE_ENCRYPTION_KEY || '').trim();
  if (!raw) {
    return { configured: false, reason: 'DATABASE_ENCRYPTION_KEY is not set.' };
  }
  if (isPlaceholderSecret(raw)) {
    return { configured: false, reason: 'DATABASE_ENCRYPTION_KEY is still set to a placeholder value.' };
  }
  if (raw.length < 16) {
    return { configured: false, reason: 'DATABASE_ENCRYPTION_KEY must be at least 16 characters.' };
  }
  return { configured: true, reason: null };
}

function deriveAesKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passphrase, salt, 32, SCRYPT_PARAMS);
}

export function isEncryptedSecret(value: string | undefined | null): boolean {
  return typeof value === 'string' && value.startsWith(SECRET_PREFIX);
}

/**
 * Encrypts sensitive string secrets (e.g. SimpleFIN Access URL) using AES-256-GCM
 * with a per-value random 16-byte scrypt salt and fresh 12-byte IV.
 */
export function encryptSecretValue(plaintext: string): string {
  const passphrase = getConfiguredEncryptionPassphrase();
  if (!passphrase) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'DATABASE_ENCRYPTION_KEY must be configured (min 16 chars, non-placeholder) before storing bank credentials.'
      );
    }
    return plaintext;
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveAesKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${SECRET_PREFIX}${salt.toString('base64')}:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
}

/**
 * Decrypts an `enc:v1:...` secret value. Returns legacy plaintext values as-is
 * alongside a `needsReencryption` flag so existing NAS databases migrate seamlessly.
 */
export function decryptSecretValue(stored: string): {
  plaintext: string;
  wasEncrypted: boolean;
  needsReencryption: boolean;
} {
  if (!isEncryptedSecret(stored)) {
    return {
      plaintext: stored,
      wasEncrypted: false,
      needsReencryption: Boolean(getConfiguredEncryptionPassphrase()),
    };
  }

  const passphrase = getConfiguredEncryptionPassphrase();
  if (!passphrase) {
    throw new Error('Cannot decrypt stored credentials: DATABASE_ENCRYPTION_KEY is missing or invalid.');
  }

  const parts = stored.slice(SECRET_PREFIX.length).split(':');
  if (parts.length !== 4) {
    throw new Error('Stored encrypted secret format is corrupted.');
  }

  const [saltB64, ivB64, tagB64, ctB64] = parts;
  const salt = Buffer.from(saltB64, 'base64');
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ctB64, 'base64');

  if (salt.length !== 16 || iv.length !== 12 || authTag.length !== 16) {
    throw new Error('Stored encrypted secret metadata is invalid.');
  }

  const key = deriveAesKey(passphrase, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');

  return { plaintext, wasEncrypted: true, needsReencryption: false };
}

/**
 * Encrypts a database file using authenticated AES-256-GCM.
 * Binary layout: [PFENC01\0 (8B) | salt (16B) | iv (12B) | authTag (16B) | ciphertext]
 */
export function encryptBufferAesGcm(rawData: Buffer, passphrase: string): Buffer {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveAesKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(rawData), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([BACKUP_MAGIC, salt, iv, authTag, ciphertext]);
}

export function decryptBufferAesGcm(encryptedData: Buffer, passphrase: string): Buffer {
  const headerLen = BACKUP_MAGIC.length + 16 + 12 + 16;
  if (encryptedData.length < headerLen) {
    throw new Error('Encrypted backup file is truncated.');
  }
  const magic = encryptedData.subarray(0, BACKUP_MAGIC.length);
  if (!crypto.timingSafeEqual(magic, BACKUP_MAGIC)) {
    throw new Error('Unrecognized encrypted backup header.');
  }
  let offset = BACKUP_MAGIC.length;
  const salt = encryptedData.subarray(offset, offset + 16);
  offset += 16;
  const iv = encryptedData.subarray(offset, offset + 12);
  offset += 12;
  const authTag = encryptedData.subarray(offset, offset + 16);
  offset += 16;
  const ciphertext = encryptedData.subarray(offset);

  const key = deriveAesKey(passphrase, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export async function createEncryptedBackupFile(srcPath: string, destPath: string): Promise<void> {
  const passphrase = getConfiguredEncryptionPassphrase();
  if (!passphrase) {
    throw new Error(
      'DATABASE_ENCRYPTION_KEY must be set to a strong passphrase (>=16 chars) to create encrypted backups.'
    );
  }
  const rawBytes = await fs.promises.readFile(srcPath);
  const encryptedBytes = encryptBufferAesGcm(rawBytes, passphrase);
  await fs.promises.writeFile(destPath, encryptedBytes, { mode: 0o600 });
}

export async function pruneBackupFiles(backupDir: string, keepCount = MAX_BACKUP_FILES): Promise<void> {
  try {
    const entries = await fs.promises.readdir(backupDir);
    const backups = entries
      .filter((name) => /^backup_\d+\.db\.enc$/.test(name))
      .sort()
      .reverse();
    if (backups.length <= keepCount) return;
    await Promise.allSettled(
      backups.slice(keepCount).map((name) => fs.promises.unlink(path.join(backupDir, name)))
    );
  } catch {
    // non-fatal
  }
}

function parseIpv4Octets(ip: string): number[] | null {
  if (net.isIP(ip) !== 4) return null;
  const octets = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (octets.length !== 4 || octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return null;
  }
  return octets;
}

function parseIpv6Groups(ipRaw: string): number[] | null {
  const zoneIdx = ipRaw.indexOf('%');
  const ip = (zoneIdx >= 0 ? ipRaw.slice(0, zoneIdx) : ipRaw).trim().toLowerCase();
  if (net.isIP(ip) !== 6) return null;

  let normalized = ip;
  const lastColon = ip.lastIndexOf(':');
  const tail = lastColon >= 0 ? ip.slice(lastColon + 1) : '';
  if (tail.includes('.')) {
    const octets = parseIpv4Octets(tail);
    if (!octets) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = normalized.split('::');
  if (doubleColonParts.length > 2) return null;

  const left = doubleColonParts[0] ? doubleColonParts[0].split(':').filter(Boolean) : [];
  const right =
    doubleColonParts.length === 2 && doubleColonParts[1]
      ? doubleColonParts[1].split(':').filter(Boolean)
      : [];

  let groupsHex: string[];
  if (doubleColonParts.length === 2) {
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groupsHex = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    if (left.length !== 8) return null;
    groupsHex = left;
  }

  const groups = groupsHex.map((g) => Number.parseInt(g, 16));
  if (groups.length !== 8 || groups.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) {
    return null;
  }
  return groups;
}

function ipv4FromTwoGroups(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

export function isLoopbackAddress(addrRaw: string | undefined | null): boolean {
  if (!addrRaw) return false;
  const ip = addrRaw.trim().toLowerCase();
  const ipType = net.isIP(ip);
  if (ipType === 4) {
    const octets = parseIpv4Octets(ip);
    return Boolean(octets && octets[0] === 127);
  }
  if (ipType === 6) {
    const g = parseIpv6Groups(ip);
    if (!g) return false;
    const zeroPrefix5 = g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0;
    // ::1 (in any expanded or compressed form)
    if (zeroPrefix5 && g[5] === 0 && g[6] === 0 && g[7] === 1) return true;
    // IPv4-mapped loopback ::ffff:127.0.0.0/104 (including expanded & hex forms)
    if (zeroPrefix5 && g[5] === 0xffff) {
      return ((g[6] >> 8) & 0xff) === 127;
    }
    return false;
  }
  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, CGNAT, multicast, documentation/test-net, NAT64-private, or unspecified range.
 */
export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase();
  const ipType = net.isIP(ip);
  if (ipType === 4) {
    const octets = parseIpv4Octets(ip);
    if (!octets) return true;
    const [a, b, c] = octets;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT / Tailscale
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918 / Docker bridges
    if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol assignments
    if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
    if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24 6to4 relay anycast
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
    if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
    if (a >= 224) return true; // multicast / reserved / broadcast
    return false;
  }

  if (ipType === 6) {
    const g = parseIpv6Groups(ip);
    if (!g) return true;
    const [g0, g1, g2, g3, g4, g5, g6, g7] = g;
    const zeroPrefix5 = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;

    // ::/96 (unspecified ::, loopback ::1, deprecated IPv4-compatible ::a.b.c.d)
    if (zeroPrefix5 && g5 === 0) return true;
    // ::ffff:0:0/96 IPv4-mapped IPv6 (compressed, expanded, dotted, or hex forms)
    if (zeroPrefix5 && g5 === 0xffff) {
      return isPrivateOrReservedIp(ipv4FromTwoGroups(g6, g7));
    }
    // ::ffff:0:0:0/96 IPv4-translated (RFC 2765)
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) {
      return true;
    }
    // 64:ff9b::/96 NAT64 well-known prefix (RFC 6052) -> inspect embedded IPv4
    if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
      return isPrivateOrReservedIp(ipv4FromTwoGroups(g6, g7));
    }
    // 64:ff9b:1::/48 NAT64 local-use prefix (RFC 8215)
    if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0x0001) return true;
    // 100::/64 Discard-Only (RFC 6666)
    if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true;
    // 2001::/32 Teredo, 2001:2::/48 benchmarking, 2001:db8::/32 documentation
    if (g0 === 0x2001 && (g1 === 0x0000 || g1 === 0x0db8 || (g1 === 0x0002 && g2 === 0x0000))) {
      return true;
    }
    // 2002::/16 6to4 -> inspect embedded IPv4 in g1:g2
    if (g0 === 0x2002) {
      return isPrivateOrReservedIp(ipv4FromTwoGroups(g1, g2));
    }
    // fc00::/7 Unique Local Address (ULA)
    if ((g0 & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-Local & fec0::/10 deprecated Site-Local
    if ((g0 & 0xffc0) === 0xfe80 || (g0 & 0xffc0) === 0xfec0) return true;
    // ff00::/8 Multicast
    if ((g0 & 0xff00) === 0xff00) return true;
    return false;
  }

  return true;
}

function getAllowedSimpleFinHosts(): Set<string> {
  const hosts = new Set<string>(DEFAULT_SIMPLEFIN_ALLOWED_HOSTS);
  const extra = (process.env.SIMPLEFIN_ALLOWED_HOSTS || '').trim();
  if (extra) {
    for (const part of extra.split(',')) {
      const host = part.trim().toLowerCase();
      if (host && /^[a-z0-9.-]+$/.test(host)) {
        hosts.add(host);
      }
    }
  }
  return hosts;
}

/**
 * Validates that a SimpleFIN claim/access URL uses HTTPS, points strictly to an
 * allowlisted SimpleFIN bridge domain, and resolves exclusively to public IPs.
 */
export async function assertSafeSimpleFinUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid SimpleFIN URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('SimpleFIN Bridge URLs must use HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || net.isIP(host) !== 0) {
    throw new Error('SimpleFIN Bridge URL must use a trusted domain name, not an IP address.');
  }

  const allowedHosts = getAllowedSimpleFinHosts();
  const isAllowedDomain =
    allowedHosts.has(host) || (host.endsWith('.simplefin.org') && /^[a-z0-9.-]+$/.test(host));
  if (!isAllowedDomain) {
    throw new Error(
      `Blocked untrusted SimpleFIN host "${host}". Only official *.simplefin.org endpoints are permitted.`
    );
  }

  if (parsed.port && parsed.port !== '443') {
    throw new Error('SimpleFIN Bridge URLs must use standard HTTPS port 443.');
  }

  let resolved: dns.LookupAddress[];
  try {
    resolved = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new Error('Unable to resolve SimpleFIN Bridge hostname.');
  }

  if (!resolved || resolved.length === 0) {
    throw new Error('SimpleFIN Bridge hostname resolved to no IP addresses.');
  }

  for (const addr of resolved) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error('Blocked SimpleFIN request resolving to a private or reserved IP address.');
    }
  }

  return parsed;
}

/**
 * Strict validation for git branch names before passing to execFile('git', ...).
 */
export function assertSafeGitBranch(branch: string): string {
  const trimmed = branch.trim();
  if (
    !trimmed ||
    trimmed.length > 128 ||
    trimmed.startsWith('-') ||
    trimmed.includes('..') ||
    trimmed.includes('@{') ||
    !/^[a-zA-Z0-9._/-]+$/.test(trimmed)
  ) {
    throw new Error('Invalid git branch name.');
  }
  return trimmed;
}

/**
 * Strict validation for GitHub HTTPS repository URLs (strips any embedded credentials).
 */
export function sanitizeGitHubRepoUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:') {
    throw new Error('GITHUB_REPO_URL must use https://.');
  }
  if (parsed.hostname.toLowerCase() !== 'github.com') {
    throw new Error('GITHUB_REPO_URL must point to github.com.');
  }
  parsed.username = '';
  parsed.password = '';
  return parsed.toString();
}

const CHILD_PROCESS_SECRET_ENV_RE =
  /^(?:APP_MASTER_PASSWORD(?:_HASH)?|DATABASE_ENCRYPTION_KEY|SIMPLEFIN_.*|WEBHOOK_SECRET|GITHUB_TOKEN|TS_AUTHKEY)$/i;

/**
 * Returns a copy of `baseEnv` with application & credential secrets stripped so
 * child `git` hooks and `npm` lifecycle scripts cannot read them.
 */
export function buildSanitizedChildEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, val] of Object.entries(baseEnv)) {
    if (val === undefined) continue;
    if (CHILD_PROCESS_SECRET_ENV_RE.test(key)) continue;
    env[key] = val;
  }
  return env;
}

/**
 * Passes GITHUB_TOKEN ephemerally via GIT_CONFIG_* environment variables so the PAT
 * is NEVER written into `.git/config` on NAS disk or exposed in `/proc/<pid>/cmdline`,
 * while stripping all other application secrets from the child environment.
 */
export function buildEphemeralGitEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...buildSanitizedChildEnv(baseEnv),
    GIT_TERMINAL_PROMPT: '0',
  };
  const token = (baseEnv.GITHUB_TOKEN || '').trim();
  if (token && !isPlaceholderSecret(token)) {
    const basicB64 = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
    env.GIT_CONFIG_COUNT = '1';
    env.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraheader';
    env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${basicB64}`;
  }
  return env;
}

export function stripDangerousKeys<T>(input: T): T {
  if (!input || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input as Record<string, any>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = stripDangerousKeys(v);
  }
  return clean as T;
}

export function stripLegacyPlaidTokens<T>(data: T): T {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  const copy: Record<string, any> = { ...(data as Record<string, any>) };
  if ('plaidAccessTokens' in copy) {
    delete copy.plaidAccessTokens;
  }
  return copy as T;
}

export function sanitizeGitOutput(text: string): string {
  return String(text || '')
    .replace(/https?:\/\/[^@\s]+@/gi, 'https://***@')
    .replace(/gh[pousr]_[A-Za-z0-9_]{16,}/g, '***')
    .replace(/github_pat_[A-Za-z0-9_]{16,}/g, '***')
    .replace(/AUTHORIZATION:\s*basic\s+[A-Za-z0-9+/=]+/gi, 'AUTHORIZATION: basic ***');
}

export function safeClientError(err: unknown, fallback = 'Internal server error'): string {
  if (process.env.NODE_ENV !== 'production' && err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

const DEFAULT_MAX_RATE_LIMIT_BUCKETS = 5_000;

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyPrefix?: string;
  maxBuckets?: number;
}) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const maxBuckets = Math.max(100, options.maxBuckets ?? DEFAULT_MAX_RATE_LIMIT_BUCKETS);

  // Periodic sweep to keep memory bounded
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }, Math.max(30_000, options.windowMs));
  sweep.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const remoteAddr = req.socket?.remoteAddress;
    const tsUser = isLoopbackAddress(remoteAddr)
      ? (req.get('tailscale-user-login') || '').trim().toLowerCase()
      : '';
    const ip = req.ip || remoteAddr || 'unknown';
    const subject = tsUser ? `ts:${tsUser}` : ip;
    const key = `${options.keyPrefix || 'rl'}:${subject}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      if (!existing && buckets.size >= maxBuckets) {
        for (const [k, v] of buckets.entries()) {
          if (v.resetAt <= now) buckets.delete(k);
          if (buckets.size < maxBuckets) break;
        }
        while (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey === undefined) break;
          buckets.delete(oldestKey);
        }
      }
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: options.message || 'Too many requests. Please try again shortly.',
        retryAfterSeconds: retryAfterSec,
      });
    }

    return next();
  };
}
