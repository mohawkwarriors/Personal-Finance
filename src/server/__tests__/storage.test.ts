import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Configure isolated temp DB + strong encryption key BEFORE dynamic imports load src/db
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-storage-test-'));
const tmpDbPath = path.join(tmpDir, 'finance.test.db');
fs.writeFileSync(tmpDbPath, '');
const testKey = 'vitest-strong-encryption-key-2026!';

process.env.DATABASE_PATH = tmpDbPath;
process.env.DATABASE_ENCRYPTION_KEY = testKey;

let initDatabase: typeof import('../../db').initDatabase;
let createConsistentDatabaseSnapshot: typeof import('../../db').createConsistentDatabaseSnapshot;
let verifySqliteFileIntegrity: typeof import('../../db').verifySqliteFileIntegrity;
let createEncryptedBackupFile: typeof import('../security').createEncryptedBackupFile;
let decryptBufferAesGcm: typeof import('../security').decryptBufferAesGcm;
let saveEncryptedReceipt: typeof import('../receipts').saveEncryptedReceipt;
let readDecryptedReceipt: typeof import('../receipts').readDecryptedReceipt;
let listReceiptAttachments: typeof import('../receipts').listReceiptAttachments;
let deleteEncryptedReceipt: typeof import('../receipts').deleteEncryptedReceipt;
let recordAuditEvent: typeof import('../audit').recordAuditEvent;
let getAuditLogs: typeof import('../audit').getAuditLogs;
let startSyncRun: typeof import('../audit').startSyncRun;
let finishSyncRun: typeof import('../audit').finishSyncRun;
let getLastSyncRun: typeof import('../audit').getLastSyncRun;
let createManualAccount: typeof import('../manualAccounts').createManualAccount;
let updateManualAccount: typeof import('../manualAccounts').updateManualAccount;
let deleteManualAccount: typeof import('../manualAccounts').deleteManualAccount;
let replaceSplitsForTransaction: typeof import('../splits').replaceSplitsForTransaction;
let getSplitsForTransaction: typeof import('../splits').getSplitsForTransaction;
let deleteSplitsForTransaction: typeof import('../splits').deleteSplitsForTransaction;
let db: typeof import('../../db').db;
let transactions: typeof import('../../db/schema').transactions;

beforeAll(async () => {
  vi.resetModules();
  const dbMod = await import('../../db');
  const schemaMod = await import('../../db/schema');
  const secMod = await import('../security');
  const receiptsMod = await import('../receipts');
  const auditMod = await import('../audit');
  const manualMod = await import('../manualAccounts');
  const splitsMod = await import('../splits');

  initDatabase = dbMod.initDatabase;
  createConsistentDatabaseSnapshot = dbMod.createConsistentDatabaseSnapshot;
  verifySqliteFileIntegrity = dbMod.verifySqliteFileIntegrity;
  db = dbMod.db;
  transactions = schemaMod.transactions;
  createEncryptedBackupFile = secMod.createEncryptedBackupFile;
  decryptBufferAesGcm = secMod.decryptBufferAesGcm;
  saveEncryptedReceipt = receiptsMod.saveEncryptedReceipt;
  readDecryptedReceipt = receiptsMod.readDecryptedReceipt;
  listReceiptAttachments = receiptsMod.listReceiptAttachments;
  deleteEncryptedReceipt = receiptsMod.deleteEncryptedReceipt;
  recordAuditEvent = auditMod.recordAuditEvent;
  getAuditLogs = auditMod.getAuditLogs;
  startSyncRun = auditMod.startSyncRun;
  finishSyncRun = auditMod.finishSyncRun;
  getLastSyncRun = auditMod.getLastSyncRun;
  createManualAccount = manualMod.createManualAccount;
  updateManualAccount = manualMod.updateManualAccount;
  deleteManualAccount = manualMod.deleteManualAccount;
  replaceSplitsForTransaction = splitsMod.replaceSplitsForTransaction;
  getSplitsForTransaction = splitsMod.getSplitsForTransaction;
  deleteSplitsForTransaction = splitsMod.deleteSplitsForTransaction;

  await initDatabase();
});

afterAll(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
});

describe('SQLite storage, atomic encrypted backups, receipts, audit logs & splits', () => {
  it('writes and retrieves audit_logs and sync_runs in temp SQLite DB', async () => {
    await recordAuditEvent('auth.login.success', { actor: 'alice@example.com', ip: '127.0.0.1' }, { method: 'passkey' });
    await recordAuditEvent('backup.create', { actor: 'system', ip: null }, { filename: 'backup_1.db.enc' });

    const logs = await getAuditLogs(10);
    expect(logs.length).toBeGreaterThanOrEqual(2);
    expect(logs[0].eventType).toBe('backup.create');
    expect(logs[1].eventType).toBe('auth.login.success');
    expect(logs[1].detail).toEqual({ method: 'passkey' });

    const runId = await startSyncRun('manual');
    expect(typeof runId).toBe('number');
    await finishSyncRun(runId, { status: 'success', accountsCount: 3, transactionsAdded: 42 });
    const last = await getLastSyncRun();
    expect(last?.status).toBe('success');
    expect(last?.accountsCount).toBe(3);
    expect(last?.transactionsAdded).toBe(42);
  });

  it('encrypts, stores, lists, decrypts, and deletes PDF receipt attachments', async () => {
    const pdfBytes = Buffer.from('%PDF-1.4\n%test-encrypted-receipt-payload\n%%EOF\n', 'utf8');
    const saved = await saveEncryptedReceipt({
      filename: 'hvac-invoice.pdf',
      buffer: pdfBytes,
      propertyId: 'prop_1',
      upgradeId: 'upg_1',
    });

    expect(saved.mimeType).toBe('application/pdf');
    expect(saved.sizeBytes).toBe(pdfBytes.length);
    expect(saved.url).toBe(`/api/receipts/${saved.id}`);

    // Verify file on disk is ciphertext (not raw PDF)
    const onDiskPath = path.join(tmpDir, 'receipts', `${saved.id}.bin.enc`);
    expect(fs.existsSync(onDiskPath)).toBe(true);
    const onDiskBytes = fs.readFileSync(onDiskPath);
    expect(onDiskBytes.subarray(0, 5).toString('ascii')).not.toBe('%PDF-');

    const listed = await listReceiptAttachments({ propertyId: 'prop_1' });
    expect(listed.some((r) => r.id === saved.id)).toBe(true);

    const read = await readDecryptedReceipt(saved.id);
    expect(read).not.toBeNull();
    expect(read!.bytes.equals(pdfBytes)).toBe(true);

    // Reject spoofed SVG payload
    await expect(
      saveEncryptedReceipt({
        filename: 'evil.svg',
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      })
    ).rejects.toThrow(/Unsupported receipt format/);

    const deleted = await deleteEncryptedReceipt(saved.id);
    expect(deleted).toBe(true);
    expect(fs.existsSync(onDiskPath)).toBe(false);
    expect(await readDecryptedReceipt(saved.id)).toBeNull();
  });

  it('supports manual account CRUD and transaction splits lifecycle', async () => {
    const created = await createManualAccount({
      name: 'Primary Residence',
      balance: 620000,
      manualKind: 'real_estate',
      valuationDate: '2026-12-01',
    });
    expect(created.id.startsWith('manual_')).toBe(true);
    expect(created.isManual).toBe(true);

    const updated = await updateManualAccount(created.id, { balance: 635000, valuationDate: '2026-12-25' });
    expect(updated?.balance).toBe(635000);

    // Insert a sample transaction linked to the manual account and test splits
    const txId = 'tx_split_test_1';
    await db.insert(transactions).values({
      id: txId,
      date: '2026-12-20',
      amount: -150,
      description: 'Costco Wholesale',
      category: 'Groceries',
      accountName: 'Primary Residence',
      accountId: created.id,
      status: 'POSTED',
      createdAt: Date.now(),
    });

    await expect(
      replaceSplitsForTransaction(
        txId,
        [
          { category: 'Groceries', amount: 100 },
          { category: 'Shopping', amount: 40 },
        ],
        (c) => c
      )
    ).rejects.toThrow(/must equal/);

    const replaced = await replaceSplitsForTransaction(
      txId,
      [
        { category: 'Groceries', amount: 100, note: 'Food' },
        { category: 'Shopping', amount: 50, note: 'Household' },
      ],
      (c) => c
    );
    expect(replaced.splits).toHaveLength(2);

    const loaded = await getSplitsForTransaction(txId);
    expect(loaded?.totalAmount).toBe(150);
    expect(loaded?.splits).toHaveLength(2);

    expect(await deleteSplitsForTransaction(txId)).toBe(true);
    expect((await getSplitsForTransaction(txId))?.splits).toEqual([]);

    expect(await deleteManualAccount(created.id)).toBe(true);
  });

  it('creates an atomic VACUUM INTO snapshot, encrypts it, decrypts it, and passes PRAGMA integrity_check', async () => {
    const rawSnapPath = path.join(tmpDir, 'snap.db');
    const encBackupPath = path.join(tmpDir, 'backup_test.db.enc');
    const restoredPath = path.join(tmpDir, 'restored.db');

    await createConsistentDatabaseSnapshot(rawSnapPath);
    expect(fs.existsSync(rawSnapPath)).toBe(true);

    await createEncryptedBackupFile(rawSnapPath, encBackupPath);
    expect(fs.existsSync(encBackupPath)).toBe(true);

    const encBytes = fs.readFileSync(encBackupPath);
    const decBytes = decryptBufferAesGcm(encBytes, testKey);
    fs.writeFileSync(restoredPath, decBytes, { mode: 0o600 });

    const integrity = await verifySqliteFileIntegrity(restoredPath);
    expect(integrity.ok).toBe(true);
    expect(integrity.integrityCheck).toBe('ok');
    expect(integrity.tables.audit_logs).toBeGreaterThanOrEqual(2);
    expect(integrity.tables.sync_runs).toBeGreaterThanOrEqual(1);
  });
});
