import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema';
import path from 'path';
import fs from 'fs';

// Resolve the database file path with persistent volume and legacy fallback support
function getDatabasePath(): string {
  if (process.env.DATABASE_PATH) {
    return process.env.DATABASE_PATH;
  }
  if (fs.existsSync('/app/db') && fs.statSync('/app/db').isDirectory()) {
    return '/app/db/finance.db';
  }
  if (process.env.NODE_ENV === 'production') {
    const prodDbDir = '/app/db';
    try {
      if (!fs.existsSync(prodDbDir)) {
        fs.mkdirSync(prodDbDir, { recursive: true });
      }
      return '/app/db/finance.db';
    } catch {
      // Fallback to local db folder if /app/db is not writable
    }
  }
  // Store database in a dedicated 'db/' directory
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

export async function initDatabase() {
  try {
    await sqlite.execute(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        amount REAL NOT NULL,
        description TEXT NOT NULL,
        category TEXT,
        account_name TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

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

    // Check if transactions table is empty; if so, seed starter transactions only if SimpleFIN is not configured
    const countResult = await sqlite.execute('SELECT COUNT(*) as count FROM transactions;');
    const count = Number(countResult.rows[0]?.count ?? 0);
    const settingsResult = await sqlite.execute("SELECT value FROM app_settings WHERE key = 'simplefin_access_url' LIMIT 1;");
    const hasSimpleFin = settingsResult.rows.length > 0 && String(settingsResult.rows[0]?.value || '').startsWith('http');

    if (count === 0 && !hasSimpleFin && !process.env.SIMPLEFIN_ACCESS_URL && !process.env.SIMPLEFIN_SETUP_TOKEN) {
      const now = new Date();
      const formatDate = (daysAgo: number) => {
        const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
        return d.toISOString().split('T')[0];
      };

      const initialTransactions = [
        { id: 'seed_1', date: formatDate(1), amount: -145.20, description: 'Whole Foods Market', category: 'Groceries', accountName: 'Chase Checking', status: 'POSTED' },
        { id: 'seed_2', date: formatDate(2), amount: -15.49, description: 'Netflix Subscription', category: 'Utilities', accountName: 'Chase Checking', status: 'POSTED' },
        { id: 'seed_3', date: formatDate(3), amount: 2900.00, description: 'Tech Corp Payroll', category: 'Income', accountName: 'Chase Checking', status: 'POSTED' },
        { id: 'seed_4', date: formatDate(4), amount: -24.50, description: 'Uber Rides', category: 'Transport', accountName: 'Chase Credit', status: 'POSTED' },
        { id: 'seed_5', date: formatDate(5), amount: -2100.00, description: 'Apartment Rent', category: 'Rent', accountName: 'Chase Checking', status: 'POSTED' },
        { id: 'seed_6', date: formatDate(6), amount: -18.75, description: 'Blue Bottle Coffee', category: 'Restaurants', accountName: 'Chase Credit', status: 'POSTED' },
      ];

      for (const tx of initialTransactions) {
        await sqlite.execute({
          sql: `INSERT OR IGNORE INTO transactions (id, date, amount, description, category, account_name, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          args: [tx.id, tx.date, tx.amount, tx.description, tx.category, tx.accountName, tx.status, Date.now()],
        });
      }
    }
  } catch (error) {
    console.error('Failed to initialize database tables:', error);
  }
}
