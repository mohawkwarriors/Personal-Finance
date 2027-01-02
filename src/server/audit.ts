import { desc, eq } from 'drizzle-orm';
import type { Request } from 'express';
import { db } from '../db';
import { auditLogs, syncRuns } from '../db/schema';
import { getTailscaleUser } from './auth';

export type AuditEventType =
  | 'auth.login.success'
  | 'auth.login.failure'
  | 'auth.logout'
  | 'auth.logout_all'
  | 'passkey.register'
  | 'passkey.login.success'
  | 'passkey.login.failure'
  | 'passkey.revoke'
  | 'backup.create'
  | 'backup.download'
  | 'backup.verify'
  | 'backup.restore'
  | 'simplefin.setup'
  | 'simplefin.invalidated'
  | 'account.manual.create'
  | 'account.manual.update'
  | 'account.manual.delete'
  | 'transactions.import'
  | 'transactions.delete_all'
  | 'transactions.split.update'
  | 'transactions.split.delete'
  | 'receipt.upload'
  | 'receipt.delete'
  | 'card_rewards.cards_removed'
  | 'export.tax_packet';

export interface AuditActorContext {
  actor?: string | null;
  ip?: string | null;
}

export function extractAuditContext(req?: Request): AuditActorContext {
  if (!req) return { actor: 'system', ip: null };
  const tsUser = getTailscaleUser(req);
  const authMethod = (req as any).authSession?.authMethod;
  const actor = tsUser || (authMethod ? `session:${authMethod}` : 'local');
  const ip = req.ip || req.socket?.remoteAddress || null;
  return { actor: actor.slice(0, 120), ip: ip ? String(ip).slice(0, 64) : null };
}

export async function recordAuditEvent(
  eventType: AuditEventType,
  ctxOrReq?: Request | AuditActorContext,
  detail?: Record<string, unknown>
): Promise<void> {
  try {
    const isReq = ctxOrReq && typeof (ctxOrReq as Request).get === 'function';
    const ctx: AuditActorContext = isReq
      ? extractAuditContext(ctxOrReq as Request)
      : (ctxOrReq as AuditActorContext) || { actor: 'system', ip: null };

    let detailJson: string | null = null;
    if (detail && Object.keys(detail).length > 0) {
      detailJson = JSON.stringify(detail).slice(0, 2000);
    }

    await db.insert(auditLogs).values({
      eventType,
      actor: ctx.actor ?? 'system',
      ip: ctx.ip ?? null,
      detailJson,
      createdAt: Date.now(),
    });
  } catch (err) {
    console.warn(`[Audit] Failed to record ${eventType}:`, err);
  }
}

export async function getAuditLogs(limit = 100) {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 100)));
  const rows = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(safeLimit);

  return rows.map((row) => {
    let detail: Record<string, unknown> | null = null;
    if (row.detailJson) {
      try {
        detail = JSON.parse(row.detailJson) as Record<string, unknown>;
      } catch {
        detail = null;
      }
    }
    return {
      id: row.id,
      eventType: row.eventType,
      actor: row.actor,
      ip: row.ip,
      detail,
      createdAt: row.createdAt,
    };
  });
}

export async function startSyncRun(
  trigger: 'manual' | 'cron' | 'setup' | 'backfill' | 'csv_import'
): Promise<number | null> {
  try {
    const [inserted] = await db
      .insert(syncRuns)
      .values({
        trigger,
        status: 'running',
        accountsCount: 0,
        transactionsAdded: 0,
        startedAt: Date.now(),
      })
      .returning({ id: syncRuns.id });
    return inserted?.id ?? null;
  } catch (err) {
    console.warn('[SyncRun] Failed to create sync run:', err);
    return null;
  }
}

export async function finishSyncRun(
  runId: number | null,
  result: {
    status: 'success' | 'partial' | 'error';
    accountsCount?: number;
    transactionsAdded?: number;
    errorMessage?: string | null;
  }
): Promise<void> {
  if (runId === null) return;
  try {
    await db
      .update(syncRuns)
      .set({
        status: result.status,
        accountsCount: Math.max(0, Math.floor(result.accountsCount ?? 0)),
        transactionsAdded: Math.max(0, Math.floor(result.transactionsAdded ?? 0)),
        errorMessage: result.errorMessage ? String(result.errorMessage).slice(0, 500) : null,
        finishedAt: Date.now(),
      })
      .where(eq(syncRuns.id, runId));
  } catch (err) {
    console.warn('[SyncRun] Failed to finalize sync run:', err);
  }
}

export async function getLastSyncRun() {
  try {
    const rows = await db
      .select()
      .from(syncRuns)
      .orderBy(desc(syncRuns.startedAt), desc(syncRuns.id))
      .limit(1);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getSyncRuns(limit = 20) {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
  try {
    return await db
      .select()
      .from(syncRuns)
      .orderBy(desc(syncRuns.startedAt), desc(syncRuns.id))
      .limit(safeLimit);
  } catch {
    return [];
  }
}
