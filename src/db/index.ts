import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema';
import path from 'path';
import fs from 'fs';

// Resolve the database file path inside the persistent project directory
function getDatabasePath(): string {
  if (process.env.DATABASE_PATH) {
    return process.env.DATABASE_PATH;
  }
  // Store database in a dedicated 'db/' directory inside the project root to guarantee persistence
  const localDbDir = path.join(process.cwd(), 'db');
  if (!fs.existsSync(localDbDir)) {
    try {
      fs.mkdirSync(localDbDir, { recursive: true });
    } catch {}
  }
  return path.join(localDbDir, 'finance.db');
}

const dbPath = getDatabasePath();

// Ensure parent directory exists
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  try {
    fs.mkdirSync(dbDir, { recursive: true });
  } catch {}
}

// Auto-migrate from any existing legacy DB files if target DB does not exist
if (!fs.existsSync(dbPath)) {
  const candidateLegacyDbs = [
    path.join(process.cwd(), 'finance.db'),
    path.join(process.cwd(), 'db', 'finance.db'),
    '/app/db/finance.db',
    path.join(process.cwd(), '..', 'finance.db'),
  ];
  for (const legacyPath of candidateLegacyDbs) {
    if (legacyPath !== dbPath && fs.existsSync(legacyPath)) {
      try {
        fs.copyFileSync(legacyPath, dbPath);
        try {
          fs.chmodSync(dbPath, 0o600);
        } catch {}
        for (const suffix of ['-wal', '-shm']) {
          const legacySidecar = `${legacyPath}${suffix}`;
          const targetSidecar = `${dbPath}${suffix}`;
          if (fs.existsSync(legacySidecar)) {
            fs.copyFileSync(legacySidecar, targetSidecar);
            try {
              fs.chmodSync(targetSidecar, 0o600);
            } catch {}
          }
        }
        console.log(`Migrated existing database from ${legacyPath} to persistent location: ${dbPath}`);
        break;
      } catch (e) {
        console.error(`Failed to copy database from ${legacyPath}:`, e);
      }
    }
  }
}

// @libsql/client connects to local SQLite files easily.
const sqlite = createClient({ url: `file:${dbPath}` });

export const db = drizzle(sqlite, { schema });

export function getResolvedDatabasePath(): string {
  return dbPath;
}

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await sqlite.execute('SELECT 1;');
    return true;
  } catch (e) {
    console.error('SQLite health check failed:', e);
    return false;
  }
}

export async function createConsistentDatabaseSnapshot(destPath: string): Promise<void> {
  await sqlite.execute({ sql: 'VACUUM INTO ?;', args: [destPath] });
  try {
    if (fs.existsSync(destPath)) {
      fs.chmodSync(destPath, 0o600);
    }
  } catch {}
}

/**
 * Opens an isolated SQLite database file (e.g. a decrypted backup temp copy)
 * and runs `PRAGMA integrity_check` plus table count sanity checks without
 * touching the live database.
 */
export async function verifySqliteFileIntegrity(filePath: string): Promise<{
  ok: boolean;
  integrityCheck: string;
  tables: Record<string, number>;
}> {
  const probe = createClient({ url: `file:${filePath}` });
  try {
    const ic = await probe.execute('PRAGMA integrity_check;');
    const integrityCheck = String(ic.rows[0]?.integrity_check ?? ic.rows[0]?.[0] ?? 'unknown');
    const ok = integrityCheck.toLowerCase() === 'ok';

    const tables: Record<string, number> = {};
    const expectedTables = [
      'accounts',
      'transactions',
      'account_balance_snapshots',
      'account_holdings',
      'app_settings',
      'audit_logs',
      'receipt_attachments',
      'sync_runs',
      'transaction_splits',
    ];
    for (const tbl of expectedTables) {
      try {
        const res = await probe.execute(`SELECT COUNT(*) AS cnt FROM ${tbl};`);
        tables[tbl] = Number(res.rows[0]?.cnt ?? 0);
      } catch {
        // Older backups may omit newer tables
      }
    }
    return { ok, integrityCheck, tables };
  } finally {
    probe.close();
  }
}

export async function checkpointDatabase() {
  try {
    await sqlite.execute('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (e) {
    console.warn('SQLite WAL checkpoint skipped:', e);
  }
}

async function ensureColumnExists(tableName: string, columnName: string, definitionSql: string) {
  const res = await sqlite.execute(`PRAGMA table_info(${tableName});`);
  const hasColumn = res.rows.some((row) => String(row.name ?? row[1] ?? '').toLowerCase() === columnName.toLowerCase());
  if (!hasColumn) {
    await sqlite.execute(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql};`);
  }
}

export async function initDatabase() {
  try {
    // High-concurrency local SQLite tuning (prevents SQLITE_BUSY under parallel API requests)
    try {
      await sqlite.execute('PRAGMA journal_mode = WAL;');
      await sqlite.execute('PRAGMA synchronous = NORMAL;');
      await sqlite.execute('PRAGMA busy_timeout = 5000;');
      await sqlite.execute('PRAGMA cache_size = -16000;');
      await sqlite.execute('PRAGMA temp_store = MEMORY;');
      await sqlite.execute('PRAGMA foreign_keys = ON;');
    } catch (pragmaErr) {
      console.warn('SQLite PRAGMA tuning warning:', pragmaErr);
    }

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        amount REAL NOT NULL,
        description TEXT NOT NULL,
        category TEXT,
        account_name TEXT NOT NULL,
        account_id TEXT,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    await ensureColumnExists('transactions', 'account_id', 'TEXT');

    await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC);");
    await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);");
    await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);");
    await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);");
    await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_transactions_account_name ON transactions(account_name);");

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS investments (
        id TEXT PRIMARY KEY,
        month TEXT NOT NULL,
        total_portfolio_value REAL NOT NULL,
        net_contributions REAL NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS backup_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp INTEGER NOT NULL,
        status TEXT NOT NULL,
        details TEXT
      );
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        org_name TEXT,
        balance REAL NOT NULL,
        available_balance REAL,
        currency TEXT DEFAULT 'USD',
        type TEXT,
        is_manual INTEGER NOT NULL DEFAULT 0,
        manual_kind TEXT,
        valuation_updated_at INTEGER,
        updated_at INTEGER NOT NULL
      );
    `);

    await ensureColumnExists('accounts', 'is_manual', 'INTEGER NOT NULL DEFAULT 0');
    await ensureColumnExists('accounts', 'manual_kind', 'TEXT');
    await ensureColumnExists('accounts', 'valuation_updated_at', 'INTEGER');

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS account_balance_snapshots (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        date TEXT NOT NULL,
        balance REAL NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_snapshots_account_date
      ON account_balance_snapshots (account_id, date);
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS account_holdings (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        symbol TEXT,
        description TEXT NOT NULL,
        shares REAL,
        market_value REAL NOT NULL,
        cost_basis REAL,
        purchase_price REAL,
        currency TEXT DEFAULT 'USD',
        updated_at INTEGER NOT NULL
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_holdings_account_id
      ON account_holdings (account_id);
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        csrf_token TEXT NOT NULL,
        auth_method TEXT NOT NULL,
        user_agent TEXT,
        tailscale_user TEXT,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at
      ON auth_sessions (expires_at);
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS webauthn_credentials (
        id TEXT PRIMARY KEY,
        public_key TEXT NOT NULL,
        counter INTEGER NOT NULL DEFAULT 0,
        transports TEXT,
        device_type TEXT,
        backed_up INTEGER NOT NULL DEFAULT 0,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER
      );
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        actor TEXT,
        ip TEXT,
        detail_json TEXT,
        created_at INTEGER NOT NULL
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
      ON audit_logs (created_at DESC);
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS receipt_attachments (
        id TEXT PRIMARY KEY,
        property_id TEXT,
        upgrade_id TEXT,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        storage_relpath TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_receipt_attachments_property
      ON receipt_attachments (property_id, upgrade_id);
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS sync_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trigger TEXT NOT NULL,
        status TEXT NOT NULL,
        accounts_count INTEGER NOT NULL DEFAULT 0,
        transactions_added INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        started_at INTEGER NOT NULL,
        finished_at INTEGER
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_sync_runs_started_at
      ON sync_runs (started_at DESC);
    `);

    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS transaction_splits (
        id TEXT PRIMARY KEY,
        transaction_id TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        note TEXT,
        created_at INTEGER NOT NULL
      );
    `);
    await sqlite.execute(`
      CREATE INDEX IF NOT EXISTS idx_transaction_splits_tx_id
      ON transaction_splits (transaction_id);
    `);

    // Ensure encrypted receipts storage dir exists with strict permissions
    const receiptsDir = path.join(path.dirname(dbPath), 'receipts');
    try {
      if (!fs.existsSync(receiptsDir)) {
        fs.mkdirSync(receiptsDir, { recursive: true, mode: 0o700 });
      }
      fs.chmodSync(receiptsDir, 0o700);
    } catch {}

    // Tighten local SQLite database & WAL/SHM sidecar file permissions where supported
    for (const candidatePath of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
      try {
        if (fs.existsSync(candidatePath)) {
          fs.chmodSync(candidatePath, 0o600);
        }
      } catch {}
    }

    // Clean up any legacy demo/seed rows from older installations so only real user data persists
    await sqlite.execute(`DELETE FROM transactions WHERE id LIKE 'seed_%' OR account_id LIKE 'demo_%';`);
    await sqlite.execute(`DELETE FROM accounts WHERE id LIKE 'demo_%';`);
  } catch (error) {
    console.error('Fatal: failed to initialize database tables:', error);
    throw error;
  }
}



