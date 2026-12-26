import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { transactions, transactionSplits } from '../db/schema';

export interface SplitPartInput {
  category: string;
  amount: number;
  note?: string | null;
}

export interface StoredTransactionSplit {
  id: string;
  transactionId: string;
  category: string;
  amount: number;
  note: string | null;
  createdAt: number;
}

export function validateSplitSum(
  transactionAmount: number,
  splits: SplitPartInput[],
  tolerance = 0.01
): { valid: boolean; targetAbs: number; sumAbs: number; diff: number } {
  const targetAbs = Math.abs(Number(transactionAmount) || 0);
  const sumAbs = splits.reduce((acc, s) => acc + Math.abs(Number(s.amount) || 0), 0);
  const diff = Math.abs(targetAbs - sumAbs);
  return {
    valid: diff <= tolerance + 1e-9,
    targetAbs,
    sumAbs: Number(sumAbs.toFixed(2)),
    diff: Number(diff.toFixed(4)),
  };
}

export async function getSplitsForTransaction(transactionId: string): Promise<{
  transactionId: string;
  totalAmount: number;
  splits: StoredTransactionSplit[];
} | null> {
  const txRows = await db
    .select({ id: transactions.id, amount: transactions.amount })
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .limit(1);
  if (txRows.length === 0) return null;

  const rows = await db
    .select()
    .from(transactionSplits)
    .where(eq(transactionSplits.transactionId, transactionId));

  return {
    transactionId,
    totalAmount: Math.abs(Number(txRows[0].amount) || 0),
    splits: rows.map((r) => ({
      id: r.id,
      transactionId: r.transactionId,
      category: r.category,
      amount: Number(r.amount),
      note: r.note ?? null,
      createdAt: r.createdAt,
    })),
  };
}

export async function getAllTransactionSplitsMap(): Promise<
  Record<string, StoredTransactionSplit[]>
> {
  try {
    const rows = await db.select().from(transactionSplits);
    const map: Record<string, StoredTransactionSplit[]> = {};
    for (const r of rows) {
      if (!map[r.transactionId]) map[r.transactionId] = [];
      map[r.transactionId].push({
        id: r.id,
        transactionId: r.transactionId,
        category: r.category,
        amount: Number(r.amount),
        note: r.note ?? null,
        createdAt: r.createdAt,
      });
    }
    return map;
  } catch {
    return {};
  }
}

export async function replaceSplitsForTransaction(
  transactionId: string,
  splits: SplitPartInput[],
  normalizeCategoryFn: (cat: string) => string
): Promise<{
  transactionId: string;
  totalAmount: number;
  splits: StoredTransactionSplit[];
}> {
  const txRows = await db
    .select({ id: transactions.id, amount: transactions.amount })
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .limit(1);
  if (txRows.length === 0) {
    throw Object.assign(new Error('Transaction not found.'), { status: 404 });
  }

  const check = validateSplitSum(txRows[0].amount, splits, 0.01);
  if (!check.valid) {
    throw Object.assign(
      new Error(
        `Split total ($${check.sumAbs.toFixed(2)}) must equal transaction amount ($${check.targetAbs.toFixed(2)}) within $0.01.`
      ),
      { status: 400 }
    );
  }

  const now = Date.now();
  const rows: StoredTransactionSplit[] = splits.map((s) => ({
    id: `spl_${crypto.randomUUID()}`,
    transactionId,
    category: normalizeCategoryFn(s.category),
    amount: Math.round(Math.abs(Number(s.amount)) * 100) / 100,
    note: s.note ? String(s.note).trim().slice(0, 240) : null,
    createdAt: now,
  }));

  await db.transaction(async (txDb) => {
    await txDb.delete(transactionSplits).where(eq(transactionSplits.transactionId, transactionId));
    for (const r of rows) {
      await txDb.insert(transactionSplits).values(r);
    }
  });

  return {
    transactionId,
    totalAmount: check.targetAbs,
    splits: rows,
  };
}

export async function deleteSplitsForTransaction(transactionId: string): Promise<boolean> {
  const txRows = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .limit(1);
  if (txRows.length === 0) return false;

  await db.delete(transactionSplits).where(eq(transactionSplits.transactionId, transactionId));
  return true;
}
