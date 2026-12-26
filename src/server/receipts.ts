import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { desc, eq, and } from 'drizzle-orm';
import { db, getResolvedDatabasePath } from '../db';
import { receiptAttachments } from '../db/schema';
import {
  decryptBufferAesGcm,
  encryptBufferAesGcm,
  getConfiguredEncryptionPassphrase,
} from './security';

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // 10 MB

export function getReceiptsStorageDir(): string {
  const dir = path.join(path.dirname(getResolvedDatabasePath()), 'receipts');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

/**
 * Validates file content strictly via magic bytes (never trusts client MIME header alone).
 * Supports PDF, PNG, JPEG, and WebP.
 */
export function detectAllowedReceiptMime(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 12) return null;

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function sanitizeReceiptFilename(raw: string): string {
  const base = path.basename(String(raw || 'receipt').replace(/[\r\n\0"]/g, '')).trim();
  const clean = base.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
  return clean || 'receipt';
}

function getReceiptPassphrase(): string {
  const configured = getConfiguredEncryptionPassphrase();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'DATABASE_ENCRYPTION_KEY must be configured (min 16 chars) before storing encrypted receipts.'
    );
  }
  // In local dev without DATABASE_ENCRYPTION_KEY, derive a deterministic local-only key
  // so developers can exercise encrypted receipt round-trips without weakening prod fail-closed.
  return crypto
    .createHash('sha256')
    .update(`pf-dev-receipt-key:${getResolvedDatabasePath()}`, 'utf8')
    .digest('hex');
}

function resolveContainedReceiptPath(storageRelpath: string): string {
  const baseDir = path.resolve(getReceiptsStorageDir());
  const fullPath = path.resolve(baseDir, path.basename(storageRelpath));
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid receipt storage path.');
  }
  return fullPath;
}

export interface StoredReceiptMeta {
  id: string;
  propertyId: string | null;
  upgradeId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
  url: string;
}

function toPublicMeta(row: typeof receiptAttachments.$inferSelect): StoredReceiptMeta {
  return {
    id: row.id,
    propertyId: row.propertyId ?? null,
    upgradeId: row.upgradeId ?? null,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    createdAt: row.createdAt,
    url: `/api/receipts/${row.id}`,
  };
}

export async function saveEncryptedReceipt(input: {
  filename: string;
  buffer: Buffer;
  propertyId?: string | null;
  upgradeId?: string | null;
}): Promise<StoredReceiptMeta> {
  if (!Buffer.isBuffer(input.buffer) || input.buffer.length === 0) {
    throw Object.assign(new Error('Receipt file is empty.'), { status: 400 });
  }
  if (input.buffer.length > MAX_RECEIPT_BYTES) {
    throw Object.assign(new Error('Receipt exceeds the 10 MB maximum file size.'), { status: 413 });
  }

  const mimeType = detectAllowedReceiptMime(input.buffer);
  if (!mimeType) {
    throw Object.assign(
      new Error('Unsupported receipt format. Only PDF, PNG, JPEG, and WebP files are allowed.'),
      { status: 400 }
    );
  }

  const passphrase = getReceiptPassphrase();
  const id = crypto.randomUUID();
  const safeName = sanitizeReceiptFilename(input.filename);
  const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');
  const storageRelpath = `${id}.bin.enc`;
  const targetPath = resolveContainedReceiptPath(storageRelpath);

  const encrypted = encryptBufferAesGcm(input.buffer, passphrase);
  await fs.promises.writeFile(targetPath, encrypted, { mode: 0o600 });

  const now = Date.now();
  const row = {
    id,
    propertyId: input.propertyId ? String(input.propertyId).trim().slice(0, 120) : null,
    upgradeId: input.upgradeId ? String(input.upgradeId).trim().slice(0, 120) : null,
    filename: safeName,
    mimeType,
    sizeBytes: input.buffer.length,
    sha256,
    storageRelpath,
    createdAt: now,
  };

  try {
    await db.insert(receiptAttachments).values(row);
  } catch (err) {
    await fs.promises.unlink(targetPath).catch(() => {});
    throw err;
  }

  return toPublicMeta(row);
}

export async function listReceiptAttachments(filters?: {
  propertyId?: string;
  upgradeId?: string;
}): Promise<StoredReceiptMeta[]> {
  const conditions = [];
  if (filters?.propertyId) {
    conditions.push(eq(receiptAttachments.propertyId, filters.propertyId));
  }
  if (filters?.upgradeId) {
    conditions.push(eq(receiptAttachments.upgradeId, filters.upgradeId));
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(receiptAttachments)
          .where(conditions.length === 1 ? conditions[0] : and(...conditions))
          .orderBy(desc(receiptAttachments.createdAt))
      : await db
          .select()
          .from(receiptAttachments)
          .orderBy(desc(receiptAttachments.createdAt));

  return rows.map(toPublicMeta);
}

export async function readDecryptedReceipt(id: string): Promise<{
  meta: StoredReceiptMeta;
  bytes: Buffer;
} | null> {
  const rows = await db
    .select()
    .from(receiptAttachments)
    .where(eq(receiptAttachments.id, id))
    .limit(1);
  if (rows.length === 0) return null;

  const row = rows[0];
  const fullPath = resolveContainedReceiptPath(row.storageRelpath);
  if (!fs.existsSync(fullPath)) return null;

  const passphrase = getReceiptPassphrase();
  const encryptedBytes = await fs.promises.readFile(fullPath);
  const bytes = decryptBufferAesGcm(encryptedBytes, passphrase);
  return { meta: toPublicMeta(row), bytes };
}

export async function deleteEncryptedReceipt(id: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(receiptAttachments)
    .where(eq(receiptAttachments.id, id))
    .limit(1);
  if (rows.length === 0) return false;

  const row = rows[0];
  await db.delete(receiptAttachments).where(eq(receiptAttachments.id, id));
  try {
    const fullPath = resolveContainedReceiptPath(row.storageRelpath);
    await fs.promises.unlink(fullPath).catch(() => {});
  } catch {
    // ignore missing file
  }
  return true;
}
