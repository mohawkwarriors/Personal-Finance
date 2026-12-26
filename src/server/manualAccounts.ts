import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { accounts, accountBalanceSnapshots, transactions, transactionSplits } from '../db/schema';

export type ManualAccountKind =
  | 'real_estate'
  | 'rsu_equity'
  | 'vehicle'
  | 'hsa_529'
  | 'cash'
  | 'credit'
  | 'loan';

function defaultAccountTypeForKind(kind: ManualAccountKind): string {
  switch (kind) {
    case 'cash':
      return 'savings';
    case 'credit':
      return 'credit';
    case 'loan':
      return 'loan';
    case 'rsu_equity':
      return 'investment';
    case 'hsa_529':
      return 'retirement';
    case 'real_estate':
    case 'vehicle':
    default:
      return 'asset';
  }
}

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function createManualAccount(input: {
  name: string;
  balance: number;
  manualKind: ManualAccountKind;
  orgName?: string | null;
  type?: string;
  currency?: string;
  valuationDate?: string;
}) {
  const now = Date.now();
  const id = `manual_${crypto.randomUUID()}`;
  const dateKey = input.valuationDate || getTodayDateKey();
  const valuationUpdatedAt = Date.parse(`${dateKey}T12:00:00Z`) || now;
  const resolvedType = input.type || defaultAccountTypeForKind(input.manualKind);

  const accountRow = {
    id,
    name: input.name.trim(),
    orgName: input.orgName?.trim() || 'Manual Account',
    balance: Number(input.balance),
    availableBalance: null,
    currency: input.currency || 'USD',
    type: resolvedType,
    isManual: 1,
    manualKind: input.manualKind,
    valuationUpdatedAt,
    updatedAt: now,
  };

  await db.transaction(async (txDb) => {
    await txDb.insert(accounts).values(accountRow);
    await txDb
      .insert(accountBalanceSnapshots)
      .values({
        id: `${id}_${dateKey}`,
        accountId: id,
        date: dateKey,
        balance: Number(input.balance),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: accountBalanceSnapshots.id,
        set: { balance: Number(input.balance), updatedAt: now },
      });
  });

  return { ...accountRow, isManual: true, holdings: [] };
}

export async function updateManualAccount(
  id: string,
  input: {
    name?: string;
    balance?: number;
    manualKind?: ManualAccountKind;
    orgName?: string | null;
    type?: string;
    currency?: string;
    valuationDate?: string;
  }
) {
  const existing = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
  if (existing.length === 0) return null;
  const current = existing[0];
  if (!current.isManual && !current.id.startsWith('manual_')) {
    throw Object.assign(new Error('Only manual accounts can be modified via this endpoint.'), {
      status: 400,
    });
  }

  const now = Date.now();
  const nextBalance = input.balance !== undefined ? Number(input.balance) : Number(current.balance);
  const nextKind = (input.manualKind ?? current.manualKind ?? 'cash') as ManualAccountKind;
  const nextType = input.type ?? (input.manualKind ? defaultAccountTypeForKind(nextKind) : current.type);
  const dateKey = input.valuationDate || getTodayDateKey();
  const nextValuationAt =
    input.valuationDate !== undefined
      ? Date.parse(`${dateKey}T12:00:00Z`) || now
      : input.balance !== undefined
        ? now
        : current.valuationUpdatedAt ?? now;

  const updates = {
    name: input.name !== undefined ? input.name.trim() : current.name,
    orgName: input.orgName !== undefined ? input.orgName?.trim() || 'Manual Account' : current.orgName,
    balance: nextBalance,
    currency: input.currency ?? current.currency ?? 'USD',
    type: nextType,
    manualKind: nextKind,
    valuationUpdatedAt: nextValuationAt,
    updatedAt: now,
  };

  await db.transaction(async (txDb) => {
    await txDb.update(accounts).set(updates).where(eq(accounts.id, id));
    if (input.name !== undefined && input.name.trim() !== current.name) {
      await txDb
        .update(transactions)
        .set({ accountName: input.name.trim() })
        .where(eq(transactions.accountId, id));
    }
    if (input.balance !== undefined || input.valuationDate !== undefined) {
      await txDb
        .insert(accountBalanceSnapshots)
        .values({
          id: `${id}_${dateKey}`,
          accountId: id,
          date: dateKey,
          balance: nextBalance,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: accountBalanceSnapshots.id,
          set: { balance: nextBalance, updatedAt: now },
        });
    }
  });

  return { ...current, ...updates, isManual: true };
}

export async function deleteManualAccount(id: string): Promise<boolean> {
  const existing = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
  if (existing.length === 0) return false;
  if (!existing[0].isManual && !existing[0].id.startsWith('manual_')) {
    throw Object.assign(new Error('Only manual accounts can be deleted via this endpoint.'), {
      status: 400,
    });
  }

  await db.transaction(async (txDb) => {
    const accountTxs = await txDb
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.accountId, id));
    for (const tx of accountTxs) {
      await txDb.delete(transactionSplits).where(eq(transactionSplits.transactionId, tx.id));
    }
    await txDb.delete(transactions).where(eq(transactions.accountId, id));
    await txDb.delete(accountBalanceSnapshots).where(eq(accountBalanceSnapshots.accountId, id));
    await txDb.delete(accounts).where(eq(accounts.id, id));
  });

  return true;
}
