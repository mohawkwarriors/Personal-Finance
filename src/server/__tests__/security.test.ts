import { describe, expect, it } from 'vitest';
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  buildSanitizedChildEnv,
  createRateLimiter,
  decryptBufferAesGcm,
  decryptSecretValue,
  encryptBufferAesGcm,
  encryptSecretValue,
  isLoopbackAddress,
  isPrivateOrReservedIp,
  sanitizeGitOutput,
  stripDangerousKeys,
} from '../security';
import {
  parseScryptPasswordHash,
  verifyMasterPassword,
  verifyMasterPasswordAsync,
} from '../auth';

function makeMockReq(overrides: Partial<Request> = {}): Request {
  const headers: Record<string, string> = {};
  return {
    ip: '198.51.100.1',
    socket: { remoteAddress: '198.51.100.1' } as any,
    get: (name: string) => headers[name.toLowerCase()],
    ...overrides,
  } as unknown as Request;
}

function makeMockRes() {
  let statusCode = 200;
  let body: any = null;
  const headers = new Map<string, string>();
  const res = {
    setHeader: (k: string, v: string) => {
      headers.set(k.toLowerCase(), String(v));
      return res;
    },
    status: (code: number) => {
      statusCode = code;
      return res;
    },
    json: (payload: any) => {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return { res, getStatus: () => statusCode, getBody: () => body, getHeaders: () => headers };
}

describe('parseScryptPasswordHash & master password verification', () => {
  const saltHex = '00112233445566778899aabbccddeeff';
  const password = 'Correct-Horse-Battery-Staple!';
  const derivedHex = crypto
    .scryptSync(password, Buffer.from(saltHex, 'hex'), 32, { N: 16384, r: 8, p: 1 })
    .toString('hex');

  it('accepts valid colon-delimited and dollar-delimited scrypt hashes', () => {
    const colon = parseScryptPasswordHash(`scrypt:${saltHex}:${derivedHex}`);
    expect(colon).not.toBeNull();
    expect(colon?.salt.length).toBe(16);
    expect(colon?.expected.length).toBe(32);

    const dollar = parseScryptPasswordHash(`scrypt$${saltHex}$${derivedHex}`);
    expect(dollar).not.toBeNull();
    expect(dollar?.salt.equals(colon!.salt)).toBe(true);
    expect(dollar?.expected.equals(colon!.expected)).toBe(true);
  });

  it('rejects empty, malformed, odd-length, short-salt, short-hash, and oversized hashes', () => {
    expect(parseScryptPasswordHash('')).toBeNull();
    expect(parseScryptPasswordHash(null)).toBeNull();
    expect(parseScryptPasswordHash('scrypt::')).toBeNull();
    expect(parseScryptPasswordHash(`scrypt:${'aa'.repeat(7)}:${derivedHex}`)).toBeNull(); // 7B salt < 8B
    expect(parseScryptPasswordHash(`scrypt:${saltHex}:${'bb'.repeat(31)}`)).toBeNull(); // 31B hash < 32B
    expect(parseScryptPasswordHash(`scrypt:${saltHex}:${'b'.repeat(65)}`)).toBeNull(); // odd-length hex
    expect(parseScryptPasswordHash(`scrypt:${saltHex}:${'ab'.repeat(129)}`)).toBeNull(); // > 256 hex chars
    expect(parseScryptPasswordHash(`scrypt:zzzz:${derivedHex}`)).toBeNull();
  });

  it('verifies passwords synchronously and asynchronously with APP_MASTER_PASSWORD_HASH', async () => {
    const prevHash = process.env.APP_MASTER_PASSWORD_HASH;
    const prevPlain = process.env.APP_MASTER_PASSWORD;
    try {
      process.env.APP_MASTER_PASSWORD_HASH = `scrypt:${saltHex}:${derivedHex}`;
      delete process.env.APP_MASTER_PASSWORD;

      expect(verifyMasterPassword(password)).toBe(true);
      expect(verifyMasterPassword('wrong-password')).toBe(false);
      expect(await verifyMasterPasswordAsync(password)).toBe(true);
      expect(await verifyMasterPasswordAsync('wrong-password')).toBe(false);

      // Short hash fails closed
      process.env.APP_MASTER_PASSWORD_HASH = `scrypt:${saltHex}:deadbeef`;
      expect(verifyMasterPassword(password)).toBe(false);
      expect(await verifyMasterPasswordAsync(password)).toBe(false);
    } finally {
      if (prevHash === undefined) delete process.env.APP_MASTER_PASSWORD_HASH;
      else process.env.APP_MASTER_PASSWORD_HASH = prevHash;
      if (prevPlain === undefined) delete process.env.APP_MASTER_PASSWORD;
      else process.env.APP_MASTER_PASSWORD = prevPlain;
    }
  });
});

describe('isPrivateOrReservedIp & isLoopbackAddress (SSRF hardening)', () => {
  it('detects loopback addresses including expanded IPv6 and IPv4-mapped forms', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('127.255.0.1')).toBe(true);
    expect(isLoopbackAddress('::1')).toBe(true);
    expect(isLoopbackAddress('0:0:0:0:0:0:0:1')).toBe(true);
    expect(isLoopbackAddress('0000:0000:0000:0000:0000:0000:0000:0001')).toBe(true);
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('::ffff:7f00:0001')).toBe(true);
    expect(isLoopbackAddress('10.0.0.1')).toBe(false);
    expect(isLoopbackAddress('93.184.216.34')).toBe(false);
  });

  it('blocks private, reserved, TEST-NET, mapped, NAT64, 6to4, ULA, and link-local IPs', () => {
    const blocked = [
      '0.0.0.0',
      '10.0.0.1',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.169.254',
      '172.16.0.1',
      '192.0.2.1', // TEST-NET-1
      '192.168.1.1',
      '198.18.0.1',
      '198.51.100.42', // TEST-NET-2
      '203.0.113.9', // TEST-NET-3
      '224.0.0.1',
      '::',
      '::1',
      '0:0:0:0:0:0:0:1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:0001',
      '::ffff:169.254.169.254',
      '::ffff:10.0.0.5',
      '64:ff9b::127.0.0.1',
      '64:ff9b::10.0.0.1',
      '64:ff9b:1::1',
      '2001:db8::1',
      '2002:0a00:0001::1', // 6to4 embedding 10.0.0.1
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
      'not-an-ip',
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
    }
  });

  it('allows legitimate public IPv4 and IPv6 addresses', () => {
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
    expect(isPrivateOrReservedIp('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
    expect(isPrivateOrReservedIp('64:ff9b::93.184.216.34')).toBe(false);
  });
});

describe('AES-256-GCM buffer & secret encryption', () => {
  const key = 'test-strong-encryption-key-2026!';

  it('round-trips binary buffers and rejects tampered header, IV, authTag, ciphertext, or wrong key', () => {
    const raw = Buffer.from('SQLite format 3\0sensitive-financial-payload', 'utf8');
    const enc = encryptBufferAesGcm(raw, key);
    expect(enc.equals(raw)).toBe(false);
    expect(decryptBufferAesGcm(enc, key).equals(raw)).toBe(true);

    // Wrong key
    expect(() => decryptBufferAesGcm(enc, 'different-encryption-key-2026!')).toThrow();

    // Truncated
    expect(() => decryptBufferAesGcm(enc.subarray(0, 20), key)).toThrow();

    // Corrupted magic header
    const badMagic = Buffer.from(enc);
    badMagic[0] ^= 0xff;
    expect(() => decryptBufferAesGcm(badMagic, key)).toThrow();

    // Corrupted IV (offset 8 + 16 = 24)
    const badIv = Buffer.from(enc);
    badIv[24] ^= 0x01;
    expect(() => decryptBufferAesGcm(badIv, key)).toThrow();

    // Corrupted authTag (offset 8 + 16 + 12 = 36)
    const badTag = Buffer.from(enc);
    badTag[36] ^= 0x01;
    expect(() => decryptBufferAesGcm(badTag, key)).toThrow();

    // Corrupted ciphertext
    const badCt = Buffer.from(enc);
    badCt[badCt.length - 1] ^= 0x01;
    expect(() => decryptBufferAesGcm(badCt, key)).toThrow();
  });

  it('round-trips string secrets and rejects invalid metadata lengths', () => {
    const prevKey = process.env.DATABASE_ENCRYPTION_KEY;
    try {
      process.env.DATABASE_ENCRYPTION_KEY = key;
      const secret = 'https://user:pass@bridge.simplefin.org/simplefin';
      const encrypted = encryptSecretValue(secret);
      expect(encrypted.startsWith('enc:v1:')).toBe(true);

      const dec = decryptSecretValue(encrypted);
      expect(dec).toEqual({
        plaintext: secret,
        wasEncrypted: true,
        needsReencryption: false,
      });

      // Reject shortened IV
      const parts = encrypted.slice('enc:v1:'.length).split(':');
      const shortIv = Buffer.from('123456').toString('base64');
      expect(() =>
        decryptSecretValue(`enc:v1:${parts[0]}:${shortIv}:${parts[2]}:${parts[3]}`)
      ).toThrow();

      // Reject shortened authTag
      const shortTag = Buffer.from('12345678').toString('base64');
      expect(() =>
        decryptSecretValue(`enc:v1:${parts[0]}:${parts[1]}:${shortTag}:${parts[3]}`)
      ).toThrow();
    } finally {
      if (prevKey === undefined) delete process.env.DATABASE_ENCRYPTION_KEY;
      else process.env.DATABASE_ENCRYPTION_KEY = prevKey;
    }
  });
});

describe('Environment sanitization, prototype-pollution stripping & rate limiter', () => {
  it('strips sensitive secrets from child process environments', () => {
    const sanitized = buildSanitizedChildEnv({
      PATH: '/usr/bin',
      NODE_ENV: 'production',
      APP_MASTER_PASSWORD: 'secret-password',
      APP_MASTER_PASSWORD_HASH: 'scrypt:aa:bb',
      DATABASE_ENCRYPTION_KEY: 'enc-key',
      SIMPLEFIN_ACCESS_URL: 'https://simplefin.org/secret',
      SIMPLEFIN_SETUP_TOKEN: 'token',
      WEBHOOK_SECRET: 'hook-secret',
      GITHUB_TOKEN: 'ghp_123',
      TS_AUTHKEY: 'tskey-auth-123',
    });

    expect(sanitized.PATH).toBe('/usr/bin');
    expect(sanitized.NODE_ENV).toBe('production');
    expect(sanitized.APP_MASTER_PASSWORD).toBeUndefined();
    expect(sanitized.APP_MASTER_PASSWORD_HASH).toBeUndefined();
    expect(sanitized.DATABASE_ENCRYPTION_KEY).toBeUndefined();
    expect(sanitized.SIMPLEFIN_ACCESS_URL).toBeUndefined();
    expect(sanitized.SIMPLEFIN_SETUP_TOKEN).toBeUndefined();
    expect(sanitized.WEBHOOK_SECRET).toBeUndefined();
    expect(sanitized.GITHUB_TOKEN).toBeUndefined();
    expect(sanitized.TS_AUTHKEY).toBeUndefined();
  });

  it('strips __proto__, constructor, and prototype keys recursively and redacts git tokens', () => {
    const dirty = JSON.parse(
      '{"safe":1,"__proto__":{"polluted":true},"nested":{"constructor":"bad","prototype":"bad","ok":2}}'
    );
    const clean = stripDangerousKeys(dirty);
    expect(Object.prototype.hasOwnProperty.call(clean, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(clean.nested, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(clean.nested, 'prototype')).toBe(false);
    expect(clean.safe).toBe(1);
    expect(clean.nested.ok).toBe(2);

    expect(sanitizeGitOutput('fatal: https://user:secret@github.com/org/repo.git')).toBe(
      'fatal: https://***@github.com/org/repo.git'
    );
    expect(sanitizeGitOutput('token ghp_abcdefghijklmnopqrstuvwxyz123456')).toBe('token ***');
  });

  it('enforces maxRequests and caps total buckets via eviction', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxBuckets: 100,
      keyPrefix: 'sec-test',
    });
    const next: NextFunction = () => {};

    // Exceed limit for one IP
    const req = makeMockReq({ ip: '203.0.113.10', socket: { remoteAddress: '203.0.113.10' } as any });
    const r1 = makeMockRes();
    const r2 = makeMockRes();
    const r3 = makeMockRes();
    limiter(req, r1.res, next);
    limiter(req, r2.res, next);
    limiter(req, r3.res, next);
    expect(r1.getStatus()).toBe(200);
    expect(r2.getStatus()).toBe(200);
    expect(r3.getStatus()).toBe(429);
    expect(r3.getHeaders().get('retry-after')).toBeDefined();

    // Flood > maxBuckets distinct IPs — oldest bucket (203.0.113.10) should be evicted
    for (let i = 0; i < 105; i++) {
      const floodReq = makeMockReq({
        ip: `198.51.100.${i % 250}`,
        socket: { remoteAddress: `198.51.100.${i % 250}` } as any,
      });
      limiter(floodReq, makeMockRes().res, next);
    }
    const afterEvict = makeMockRes();
    limiter(req, afterEvict.res, next);
    expect(afterEvict.getStatus()).toBe(200);
  });

  it('keys loopback requests by Tailscale-User-Login when behind Tailscale Serve', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      keyPrefix: 'ts-test',
    });
    const next: NextFunction = () => {};

    const aliceReq = makeMockReq({
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' } as any,
      get: ((h: string) =>
        h.toLowerCase() === 'tailscale-user-login' ? 'alice@example.com' : undefined) as Request['get'],
    });
    const bobReq = makeMockReq({
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' } as any,
      get: ((h: string) =>
        h.toLowerCase() === 'tailscale-user-login' ? 'bob@example.com' : undefined) as Request['get'],
    });

    const a1 = makeMockRes();
    const a2 = makeMockRes();
    const b1 = makeMockRes();
    limiter(aliceReq, a1.res, next);
    limiter(aliceReq, a2.res, next);
    limiter(bobReq, b1.res, next);

    expect(a1.getStatus()).toBe(200);
    expect(a2.getStatus()).toBe(429);
    expect(b1.getStatus()).toBe(200);
  });
});
