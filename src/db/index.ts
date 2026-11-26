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

    // Check if transactions table is empty; if so, seed starter transactions only if SimpleFIN is not configured or marked invalid
    const countResult = await sqlite.execute('SELECT COUNT(*) as count FROM transactions;');
    const count = Number(countResult.rows[0]?.count ?? 0);
    const settingsResult = await sqlite.execute("SELECT value FROM app_settings WHERE key = 'simplefin_access_url' LIMIT 1;");
    const invalidResult = await sqlite.execute("SELECT value FROM app_settings WHERE key = 'simplefin_invalid_status' LIMIT 1;");
    const isInvalid = invalidResult.rows.length > 0 && String(invalidResult.rows[0]?.value) === 'true';
    const hasSimpleFin = !isInvalid && settingsResult.rows.length > 0 && String(settingsResult.rows[0]?.value || '').startsWith('http');

    if (count === 0 && !hasSimpleFin) {
      await seedDemoTransactionsIfEmpty();
    } else if (!hasSimpleFin) {
      // Ensure multi-brand retail & fuel demo items are present (Costco, Kroger, Safeway) to showcase dynamic rule engine
      const now = new Date();
      const formatDate = (daysAgo: number) => {
        const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
        return d.toISOString().split('T')[0];
      };
      await sqlite.execute({
        sql: `INSERT OR IGNORE INTO transactions (id, date, amount, description, category, account_name, account_id, status, created_at)
              VALUES ('seed_costco_whse_1', ?, -186.40, 'Costco Wholesale #471', 'Groceries', 'Chase Credit', 'demo_liab_1', 'POSTED', ?),
                     ('seed_costco_gas_1', ?, -54.30, 'Costco Whse #471 Gas', 'Transportation', 'Chase Credit', 'demo_liab_1', 'POSTED', ?),
                     ('seed_kroger_store_1', ?, -94.20, 'Kroger Supermarket #1234', 'Groceries', 'Chase Credit', 'demo_liab_1', 'POSTED', ?),
                     ('seed_kroger_fuel_1', ?, -48.50, 'Kroger Fuel #1234', 'Transportation', 'Chase Credit', 'demo_liab_1', 'POSTED', ?),
                     ('seed_safeway_gas_1', ?, -52.10, 'Safeway Gas Station #501', 'Transportation', 'Chase Credit', 'demo_liab_1', 'POSTED', ?);`,
        args: [
          formatDate(3), Date.now(),
          formatDate(5), Date.now(),
          formatDate(4), Date.now(),
          formatDate(6), Date.now(),
          formatDate(7), Date.now(),
        ],
      });
      await sqlite.execute({
        sql: `UPDATE transactions SET amount = -1800.00, description = 'Zelle to Landlord (Monthly Rent)' WHERE id = 'seed_transfer_4' AND amount = -75;`,
      });
    }
  } catch (error) {
    console.error('Failed to initialize database tables:', error);
  }
}

export async function seedDemoTransactions(force: boolean = false): Promise<boolean> {
  try {
    if (!force) {
      const countResult = await sqlite.execute('SELECT COUNT(*) as count FROM transactions;');
      const count = Number(countResult.rows[0]?.count ?? 0);
      if (count > 0) return false;
    }

    const now = new Date();
    const formatDate = (daysAgo: number) => {
      const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      return d.toISOString().split('T')[0];
    };

    const initialTransactions = [
      // Credit Card Expenses - Amex Gold
      { id: 'seed_amex_1', date: formatDate(1), amount: -82.40, description: "Trader Joe's", category: 'Groceries', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_2', date: formatDate(2), amount: -128.50, description: 'Nobu Restaurant', category: 'Dining', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_3', date: formatDate(3), amount: -35.20, description: 'Uber Eats', category: 'Dining', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_4', date: formatDate(5), amount: -240.00, description: 'Delta Air Lines', category: 'Travel', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_5', date: formatDate(7), amount: -65.10, description: 'Sweetgreen', category: 'Dining', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_6', date: formatDate(9), amount: -129.00, description: 'Apple Store', category: 'Shopping', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },

      // Credit Card Expenses - Chase Credit Card
      { id: 'seed_chase_1', date: formatDate(1), amount: -145.20, description: 'Whole Foods Market', category: 'Groceries', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_2', date: formatDate(2), amount: -15.49, description: 'Netflix Subscription', category: 'Subscriptions', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_costco_whse_1', date: formatDate(3), amount: -186.40, description: 'Costco Wholesale #471', category: 'Groceries', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_3', date: formatDate(4), amount: -24.50, description: 'Uber Rides', category: 'Transportation', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_costco_gas_1', date: formatDate(5), amount: -54.30, description: 'Costco Whse #471 Gas', category: 'Transportation', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_kroger_store_1', date: formatDate(4), amount: -94.20, description: 'Kroger Supermarket #1234', category: 'Groceries', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_kroger_fuel_1', date: formatDate(6), amount: -48.50, description: 'Kroger Fuel #1234', category: 'Transportation', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_safeway_gas_1', date: formatDate(7), amount: -52.10, description: 'Safeway Gas Station #501', category: 'Transportation', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_4', date: formatDate(6), amount: -18.75, description: 'Blue Bottle Coffee', category: 'Dining', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_5', date: formatDate(8), amount: -58.20, description: 'Chevron Gas Station', category: 'Transportation', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_6', date: formatDate(11), amount: -85.00, description: 'Equinox Gym & Fitness', category: 'Health / Beauty', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_7', date: formatDate(14), amount: -42.00, description: 'AMC Theatres Movies', category: 'Entertainment', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_rental_exp_1', date: formatDate(12), amount: -285.00, description: 'Home Depot - Rental Property Water Heater Valve Repair', category: 'Rental Property Expenses', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },

      // Zelle & Venmo Transfers (from Checking)
      { id: 'seed_transfer_1', date: formatDate(2), amount: -42.50, description: 'Venmo to Alex (Dinner split)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_2', date: formatDate(4), amount: -120.00, description: 'Zelle to Sarah (Utilities reimbursement)', category: 'Utilities', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_3', date: formatDate(6), amount: 85.00, description: 'Venmo from Dave (Concert ticket)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_4', date: formatDate(8), amount: -1800.00, description: 'Zelle to Landlord (Monthly Rent)', category: 'Rent', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },

      // Stock Transfers & Dividends / Income (should be excluded from spending transactions card)
      { id: 'seed_stock_1', date: formatDate(5), amount: -1000.00, description: 'Transfer to Vanguard S&P 500 Index Fund', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_stock_2', date: formatDate(10), amount: -500.00, description: 'Fidelity Brokerage Account Transfer', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_income_1', date: formatDate(3), amount: 2900.00, description: 'Tech Corp Payroll Direct Deposit', category: 'Income', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_income_2', date: formatDate(7), amount: 48.20, description: 'Apple Inc Dividend Distribution', category: 'Income', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
    ];

    const nowTs = Date.now();
    await sqlite.batch(
      initialTransactions.map((tx) => ({
        sql: `INSERT OR IGNORE INTO transactions (id, date, amount, description, category, account_name, account_id, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [tx.id, tx.date, tx.amount, tx.description, tx.category, tx.accountName, tx.accountId, tx.status, nowTs],
      })),
      'write'
    );
    return true;
  } catch (e) {
    console.error('Error seeding demo transactions:', e);
    return false;
  }
}

export const seedDemoTransactionsIfEmpty = () => seedDemoTransactions(false);

