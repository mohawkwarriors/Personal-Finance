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

export async function checkpointDatabase() {
  try {
    await sqlite.execute('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (e) {
    console.warn('SQLite WAL checkpoint skipped:', e);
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

    // Ensure account_id column exists if table was previously created without it
    try {
      await sqlite.execute("ALTER TABLE transactions ADD COLUMN account_id TEXT;");
    } catch {}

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
        updated_at INTEGER NOT NULL
      );
    `);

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

    // Tighten local SQLite database file permissions where supported by the host filesystem
    try {
      if (fs.existsSync(dbPath)) {
        fs.chmodSync(dbPath, 0o600);
      }
    } catch {}

    // Clean up any legacy demo/seed rows from older installations so only real user data persists
    await sqlite.execute(`DELETE FROM transactions WHERE id LIKE 'seed_%' OR account_id LIKE 'demo_%';`);
    await sqlite.execute(`DELETE FROM accounts WHERE id LIKE 'demo_%';`);
  } catch (error) {
    console.error('Failed to initialize database tables:', error);
  }
}



