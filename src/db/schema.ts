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
  isManual: integer('is_manual').notNull().default(0),
  manualKind: text('manual_kind'), // real_estate, rsu_equity, vehicle, hsa_529, cash, credit, loan
  valuationUpdatedAt: integer('valuation_updated_at'),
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

export const authSessions = sqliteTable('auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  csrfToken: text('csrf_token').notNull(),
  authMethod: text('auth_method').notNull(), // 'password' | 'passkey'
  userAgent: text('user_agent'),
  tailscaleUser: text('tailscale_user'),
  createdAt: integer('created_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
});

export const webauthnCredentials = sqliteTable('webauthn_credentials', {
  id: text('id').primaryKey(), // base64url credential ID
  publicKey: text('public_key').notNull(), // base64url COSE public key
  counter: integer('counter').notNull().default(0),
  transports: text('transports'), // JSON array of AuthenticatorTransportFuture
  deviceType: text('device_type'), // 'singleDevice' | 'multiDevice'
  backedUp: integer('backed_up').notNull().default(0),
  name: text('name').notNull(),
  createdAt: integer('created_at').notNull(),
  lastUsedAt: integer('last_used_at'),
});

export const auditLogs = sqliteTable('audit_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  eventType: text('event_type').notNull(),
  actor: text('actor'),
  ip: text('ip'),
  detailJson: text('detail_json'),
  createdAt: integer('created_at').notNull(),
});

export const receiptAttachments = sqliteTable('receipt_attachments', {
  id: text('id').primaryKey(),
  propertyId: text('property_id'),
  upgradeId: text('upgrade_id'),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  storageRelpath: text('storage_relpath').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const syncRuns = sqliteTable('sync_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  trigger: text('trigger').notNull(), // 'manual' | 'cron' | 'setup' | 'backfill' | 'csv_import'
  status: text('status').notNull(), // 'running' | 'success' | 'partial' | 'error'
  accountsCount: integer('accounts_count').notNull().default(0),
  transactionsAdded: integer('transactions_added').notNull().default(0),
  errorMessage: text('error_message'),
  startedAt: integer('started_at').notNull(),
  finishedAt: integer('finished_at'),
});

export const transactionSplits = sqliteTable('transaction_splits', {
  id: text('id').primaryKey(),
  transactionId: text('transaction_id').notNull(),
  category: text('category').notNull(),
  amount: real('amount').notNull(), // Positive absolute dollar amount
  note: text('note'),
  createdAt: integer('created_at').notNull(),
});
