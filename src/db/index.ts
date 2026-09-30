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
        account_id TEXT,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    // Ensure account_id column exists if table was previously created without it
    try {
      await sqlite.execute("ALTER TABLE transactions ADD COLUMN account_id TEXT;");
    } catch {}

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

    const now = new Date();
    const formatDate = (daysAgo: number) => {
      const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      return d.toISOString().split('T')[0];
    };

    const initialTransactions = [
      // Credit Card Expenses - Amex Gold
      { id: 'seed_amex_1', date: formatDate(1), amount: -82.40, description: "Trader Joe's", category: 'Groceries', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_2', date: formatDate(2), amount: -128.50, description: 'Nobu Restaurant', category: 'Restaurants', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_3', date: formatDate(3), amount: -35.20, description: 'Uber Eats', category: 'Restaurants', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_4', date: formatDate(5), amount: -240.00, description: 'Delta Air Lines', category: 'Travel', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_5', date: formatDate(7), amount: -65.10, description: 'Sweetgreen', category: 'Restaurants', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_6', date: formatDate(9), amount: -129.00, description: 'Apple Store', category: 'Shopping', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },

      // Credit Card Expenses - Chase Credit Card
      { id: 'seed_chase_1', date: formatDate(1), amount: -145.20, description: 'Whole Foods Market', category: 'Groceries', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_2', date: formatDate(2), amount: -15.49, description: 'Netflix Subscription', category: 'Subscriptions', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_3', date: formatDate(4), amount: -24.50, description: 'Uber Rides', category: 'Car', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_4', date: formatDate(6), amount: -18.75, description: 'Blue Bottle Coffee', category: 'Restaurants', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_5', date: formatDate(8), amount: -58.20, description: 'Chevron Gas Station', category: 'Car', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_6', date: formatDate(11), amount: -85.00, description: 'Equinox Gym & Fitness', category: 'Health', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_7', date: formatDate(14), amount: -42.00, description: 'AMC Theatres Movies', category: 'Entertainment', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },

      // Zelle & Venmo Transfers (from Checking)
      { id: 'seed_transfer_1', date: formatDate(2), amount: -42.50, description: 'Venmo to Alex (Dinner split)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_2', date: formatDate(4), amount: -120.00, description: 'Zelle to Sarah (Utilities reimbursement)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_3', date: formatDate(6), amount: 85.00, description: 'Venmo from Dave (Concert ticket)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_4', date: formatDate(8), amount: -75.00, description: 'Zelle to Landlord (Monthly Rent part)', category: 'Rent', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },

      // Stock Transfers & Dividends / Income (should be excluded from spending transactions card)
      { id: 'seed_stock_1', date: formatDate(5), amount: -1000.00, description: 'Transfer to Vanguard S&P 500 Index Fund', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_stock_2', date: formatDate(10), amount: -500.00, description: 'Fidelity Brokerage Account Transfer', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_income_1', date: formatDate(3), amount: 2900.00, description: 'Tech Corp Payroll Direct Deposit', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_income_2', date: formatDate(7), amount: 48.20, description: 'Apple Inc Dividend Distribution', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
    ];

    if (count === 0 && !hasSimpleFin && !process.env.SIMPLEFIN_ACCESS_URL) {
      await seedDemoTransactionsIfEmpty();
    }
  } catch (error) {
    console.error('Failed to initialize database tables:', error);
  }
}

export async function seedDemoTransactionsIfEmpty(): Promise<boolean> {
  try {
    const countResult = await sqlite.execute('SELECT COUNT(*) as count FROM transactions;');
    const count = Number(countResult.rows[0]?.count ?? 0);
    if (count > 0) return false;

    const now = new Date();
    const formatDate = (daysAgo: number) => {
      const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      return d.toISOString().split('T')[0];
    };

    const initialTransactions = [
      // Credit Card Expenses - Amex Gold
      { id: 'seed_amex_1', date: formatDate(1), amount: -82.40, description: "Trader Joe's", category: 'Groceries', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_2', date: formatDate(2), amount: -128.50, description: 'Nobu Restaurant', category: 'Restaurants', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_3', date: formatDate(3), amount: -35.20, description: 'Uber Eats', category: 'Restaurants', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_4', date: formatDate(5), amount: -240.00, description: 'Delta Air Lines', category: 'Travel', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_5', date: formatDate(7), amount: -65.10, description: 'Sweetgreen', category: 'Restaurants', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },
      { id: 'seed_amex_6', date: formatDate(9), amount: -129.00, description: 'Apple Store', category: 'Shopping', accountName: 'Amex Gold', accountId: 'demo_liab_2', status: 'POSTED' },

      // Credit Card Expenses - Chase Credit Card
      { id: 'seed_chase_1', date: formatDate(1), amount: -145.20, description: 'Whole Foods Market', category: 'Groceries', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_2', date: formatDate(2), amount: -15.49, description: 'Netflix Subscription', category: 'Subscriptions', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_3', date: formatDate(4), amount: -24.50, description: 'Uber Rides', category: 'Car', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_4', date: formatDate(6), amount: -18.75, description: 'Blue Bottle Coffee', category: 'Restaurants', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_5', date: formatDate(8), amount: -58.20, description: 'Chevron Gas Station', category: 'Car', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_6', date: formatDate(11), amount: -85.00, description: 'Equinox Gym & Fitness', category: 'Health', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },
      { id: 'seed_chase_7', date: formatDate(14), amount: -42.00, description: 'AMC Theatres Movies', category: 'Entertainment', accountName: 'Chase Credit', accountId: 'demo_liab_1', status: 'POSTED' },

      // Zelle & Venmo Transfers (from Checking)
      { id: 'seed_transfer_1', date: formatDate(2), amount: -42.50, description: 'Venmo to Alex (Dinner split)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_2', date: formatDate(4), amount: -120.00, description: 'Zelle to Sarah (Utilities reimbursement)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_3', date: formatDate(6), amount: 85.00, description: 'Venmo from Dave (Concert ticket)', category: 'Transfers', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_transfer_4', date: formatDate(8), amount: -75.00, description: 'Zelle to Landlord (Monthly Rent part)', category: 'Rent', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },

      // Stock Transfers & Dividends / Income (should be excluded from spending transactions card)
      { id: 'seed_stock_1', date: formatDate(5), amount: -1000.00, description: 'Transfer to Vanguard S&P 500 Index Fund', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_stock_2', date: formatDate(10), amount: -500.00, description: 'Fidelity Brokerage Account Transfer', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_income_1', date: formatDate(3), amount: 2900.00, description: 'Tech Corp Payroll Direct Deposit', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
      { id: 'seed_income_2', date: formatDate(7), amount: 48.20, description: 'Apple Inc Dividend Distribution', category: 'Other', accountName: 'Chase Checking', accountId: 'acc_cash_1', status: 'POSTED' },
    ];

    for (const tx of initialTransactions) {
      await sqlite.execute({
        sql: `INSERT OR IGNORE INTO transactions (id, date, amount, description, category, account_name, account_id, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [tx.id, tx.date, tx.amount, tx.description, tx.category, tx.accountName, tx.accountId, tx.status, Date.now()],
      });
    }
    return true;
  } catch (e) {
    console.error('Error seeding demo transactions:', e);
    return false;
  }
}
