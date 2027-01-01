import { z } from 'zod';
import type { Request, Response, NextFunction } from 'express';
import { stripDangerousKeys } from './security';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const manualAccountKindSchema = z.enum([
  'real_estate',
  'rsu_equity',
  'vehicle',
  'hsa_529',
  'cash',
  'credit',
  'loan',
]);

export const accountPatchSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(120, 'Account name max 120 characters'),
});

export const manualAccountCreateSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(120),
  balance: z.coerce.number().finite('Balance must be a finite number'),
  manualKind: manualAccountKindSchema,
  orgName: z.string().trim().max(120).optional().nullable(),
  type: z.enum(['checking', 'savings', 'credit', 'loan', 'investment', 'retirement', 'asset']).optional(),
  currency: z.string().trim().regex(/^[A-Z]{3}$/).optional().default('USD'),
  valuationDate: z.string().trim().regex(ISO_DATE_RE, 'valuationDate must be YYYY-MM-DD').optional(),
});

export const manualAccountUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  balance: z.coerce.number().finite().optional(),
  manualKind: manualAccountKindSchema.optional(),
  orgName: z.string().trim().max(120).optional().nullable(),
  type: z.enum(['checking', 'savings', 'credit', 'loan', 'investment', 'retirement', 'asset']).optional(),
  currency: z.string().trim().regex(/^[A-Z]{3}$/).optional(),
  valuationDate: z.string().trim().regex(ISO_DATE_RE, 'valuationDate must be YYYY-MM-DD').optional(),
});

export const categoryUpdateSchema = z.object({
  category: z.string().trim().min(1, 'Category string is required').max(80),
  keywordOverride: z.string().trim().max(120).optional(),
  isUndo: z.boolean().optional(),
});

export const bulkCategorySchema = z.object({
  ids: z.array(z.string().trim().min(1).max(200)).min(1, 'At least one transaction ID is required').max(5000),
  category: z.string().trim().min(1, 'Category string is required').max(80),
  applyToAllMatchingMerchants: z.boolean().optional().default(true),
});

export const categoryRuleCreateSchema = z.object({
  keyword: z.string().trim().min(2, 'Keyword must be at least 2 characters').max(120),
  category: z.string().trim().min(1, 'Category is required').max(80),
});

export const categoryRulesSyncSchema = z.object({
  rules: z
    .array(
      z.object({
        id: z.string().trim().max(120).optional(),
        keyword: z.string().trim().min(1).max(120),
        category: z.string().trim().min(1).max(80),
        learnedAt: z.number().finite().optional(),
      })
    )
    .max(5000)
    .optional(),
  overrides: z.record(z.string().min(1).max(200), z.string().min(1).max(80)).optional(),
});

export const layoutSaveSchema = z.object({
  layoutConfig: z.record(z.string(), z.unknown()),
  updatedAt: z.union([z.number().finite(), z.string()]).optional(),
});

export const emergencyFundConfigSchema = z.object({
  mode: z.enum(['all', 'custom']).optional(),
  accountIds: z.array(z.string().max(200)).max(200).optional(),
  targetMonths: z.number().finite().min(1).max(36).optional(),
  updatedAt: z.number().finite().optional(),
});

export const accountSettingsSchema = z.object({
  customNames: z.record(z.string(), z.string().max(120)).optional(),
  classifications: z.record(z.string(), z.unknown()).optional(),
  visibility: z.record(z.string(), z.unknown()).optional(),
  ownership: z.record(z.string(), z.unknown()).optional(),
  ownershipColors: z.record(z.string(), z.unknown()).optional().nullable(),
  ownerProfiles: z.record(z.string(), z.unknown()).optional().nullable(),
  showZakatTab: z.boolean().optional().nullable(),
  hiddenTabs: z.array(z.string().max(80)).max(50).optional().nullable(),
  sidebarNavGroups: z.array(z.unknown()).max(50).optional().nullable(),
  zakatSettings: z.record(z.string(), z.unknown()).optional().nullable(),
  goalsPlan: z.record(z.string(), z.unknown()).optional().nullable(),
  cardRewards: z.record(z.string(), z.unknown()).optional().nullable(),
  rentalProperties: z.array(z.unknown()).max(200).optional().nullable(),
  rentalExpenses: z.array(z.unknown()).max(5000).optional().nullable(),
  rentalUpgrades: z.array(z.unknown()).max(5000).optional().nullable(),
  financeTrackerData: z.record(z.string(), z.unknown()).optional().nullable(),
  graphAccountFilters: z.record(z.string(), z.unknown()).optional().nullable(),
  spendingHiddenCategories: z.array(z.string().max(80)).max(100).optional().nullable(),
  globalPlotGranularity: z.string().max(40).optional().nullable(),
  plotGranularities: z.record(z.string(), z.string().max(40)).optional().nullable(),
  chartColors: z.record(z.string(), z.string().max(64)).optional().nullable(),
  emergencyFundAccountId: z.string().max(200).optional().nullable(),
  emergencyFundConfig: emergencyFundConfigSchema.optional().nullable(),
  updatedAt: z.union([z.number().finite(), z.string()]).optional(),
});

export const transactionImportSchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required').max(200),
  accountName: z.string().trim().max(120).optional(),
  format: z.enum(['csv', 'ofx', 'qfx']),
  content: z.string().min(1, 'Import file content is empty').max(12 * 1024 * 1024, 'Import content exceeds 12MB limit'),
  columnMapping: z
    .object({
      date: z.union([z.string().min(1).max(80), z.number().int().min(0).max(50)]),
      description: z.union([z.string().min(1).max(80), z.number().int().min(0).max(50)]),
      amount: z.union([z.string().min(1).max(80), z.number().int().min(0).max(50)]).optional(),
      debit: z.union([z.string().min(1).max(80), z.number().int().min(0).max(50)]).optional(),
      credit: z.union([z.string().min(1).max(80), z.number().int().min(0).max(50)]).optional(),
      category: z.union([z.string().min(1).max(80), z.number().int().min(0).max(50)]).optional(),
    })
    .optional(),
  defaultCategory: z.string().trim().max(80).optional(),
});

export const transactionSplitsPutSchema = z.object({
  splits: z
    .array(
      z.object({
        category: z.string().trim().min(1, 'Split category is required').max(80),
        amount: z.coerce.number().finite().positive('Split amount must be positive'),
        note: z.string().trim().max(240).optional().nullable(),
      })
    )
    .min(2, 'A transaction split requires at least 2 parts')
    .max(25, 'Maximum 25 split parts per transaction'),
});

export const backupVerifySchema = z.object({
  filename: z
    .string()
    .trim()
    .regex(/^backup_\d+\.db\.enc$/, 'Invalid backup filename format'),
});

export const backupRestoreSchema = z.object({
  filename: z
    .string()
    .trim()
    .regex(/^backup_\d+\.db\.enc$/, 'Invalid backup filename format'),
  confirm: z.literal('RESTORE_DATABASE'),
});

export const receiptUploadJsonSchema = z.object({
  filename: z.string().trim().min(1, 'filename is required').max(200),
  dataBase64: z.string().min(1, 'dataBase64 is required'),
  mimeType: z.string().trim().max(100).optional(),
  propertyId: z.string().trim().max(120).optional().nullable(),
  upgradeId: z.string().trim().max(120).optional().nullable(),
});

export function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) return 'Invalid request payload.';
  const pathStr = first.path.length > 0 ? `${first.path.join('.')}: ` : '';
  return `${pathStr}${first.message}`;
}

export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const clean = stripDangerousKeys(req.body ?? {});
    const parsed = schema.safeParse(clean);
    if (!parsed.success) {
      return res.status(400).json({
        error: formatZodError(parsed.error),
      });
    }
    req.body = parsed.data;
    return next();
  };
}
