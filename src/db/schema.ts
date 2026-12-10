import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const transactions = sqliteTable('transactions', {
  id: text('id').primaryKey(),
  date: text('date').notNull(), // YYYY-MM-DD format
  amount: real('amount').notNull(), // Negative for expenses, positive for income
  description: text('description').notNull(),
  category: text('category'), // e.g. Utilities, Groceries, Rent, Restaurants, General Shopping, Other
  accountName: text('account_name').notNull(),
  accountId: text('account_id'),
  status: text('status').notNull(), // 'PENDING' or 'POSTED'
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const investments = sqliteTable('investments', {
  id: text('id').primaryKey(),
  month: text('month').notNull(), // YYYY-MM format
  totalPortfolioValue: real('total_portfolio_value').notNull(),
  netContributions: real('net_contributions').notNull(), // manual or synced monthly net contributions
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const backupLogs = sqliteTable('backup_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  timestamp: integer('timestamp').notNull(),
  status: text('status').notNull(), // 'SUCCESS' or 'FAILED'
  details: text('details'),
});

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  orgName: text('org_name'),
  balance: real('balance').notNull(),
  availableBalance: real('available_balance'),
  currency: text('currency').default('USD'),
  type: text('type'), // checking, savings, credit, investment
  updatedAt: integer('updated_at').notNull(),
});

export const accountBalanceSnapshots = sqliteTable('account_balance_snapshots', {
  id: text('id').primaryKey(), // `${accountId}_${date}`
  accountId: text('account_id').notNull(),
  date: text('date').notNull(), // YYYY-MM-DD
  balance: real('balance').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const accountHoldings = sqliteTable('account_holdings', {
  id: text('id').primaryKey(), // `${accountId}_${holdingId}`
  accountId: text('account_id').notNull(),
  symbol: text('symbol'),
  description: text('description').notNull(),
  shares: real('shares'),
  marketValue: real('market_value').notNull(),
  costBasis: real('cost_basis'), // Normalized TOTAL position cost basis (null when omitted/zero by institution)
  purchasePrice: real('purchase_price'),
  currency: text('currency').default('USD'),
  updatedAt: integer('updated_at').notNull(),
});

