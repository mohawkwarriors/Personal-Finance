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

const isValidIsoDateStr = (s: string) => {
  if (!ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (y < 1970 || y > 2199 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(y, m, 0).getDate();
};
const isoDateSchema = z.string().trim().refine(isValidIsoDateStr, 'Invalid calendar date (expected YYYY-MM-DD)');
const rewardsOwnerSchema = z.enum(['primary', 'partner', 'joint']);
const perkCadenceSchema = z.enum([
  'monthly', 'quarterly', 'semiannual', 'annual_calendar', 'annual_cardmember', 'multi_year', 'one_time',
]);
const perkKindSchema = z.enum(['credit', 'benefit', 'sub_tracker', 'offer']);
const perkMatchModeSchema = z.enum(['credit', 'spend', 'manual_only']);
const perkCategorySchema = z.enum([
  'travel', 'dining', 'entertainment', 'retail', 'rideshare', 'wellness', 'fee_credit', 'certificate', 'offer', 'bonus', 'other',
]);
const pointsCurrencySchema = z.enum([
  'amex_mr', 'chase_ur', 'capital_one', 'citi_typ', 'bilt', 'cash_back', 'airline', 'hotel', 'custom',
]);

export const cardRewardsStateSchema = z.object({
  version: z.literal(1).optional().default(1),
  cards: z.array(
    z.object({
      id: z.string().trim().min(1).max(80),
      linkedAccountId: z.string().trim().max(120).optional().nullable(),
      presetId: z.string().trim().max(60).optional(),
      nickname: z.string().trim().min(1).max(80),
      issuer: z.string().trim().max(80).optional().default('Issuer'),
      last4: z.string().trim().regex(/^\d{4}$/).optional(),
      ownerTag: rewardsOwnerSchema.optional().default('primary'),
      annualFee: z.number().finite().min(0).max(25_000).optional().default(0),
      anniversaryDate: z
        .string()
        .trim()
        .max(10)
        .refine((s) => {
          if (isValidIsoDateStr(s)) return true;
          const md = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
          if (!md) return false;
          const m = Number(md[1]);
          const d = Number(md[2]);
          return m >= 1 && m <= 12 && d >= 1 && d <= new Date(2024, m, 0).getDate();
        }, 'Invalid anniversaryDate (expected MM-DD or YYYY-MM-DD)')
        .optional(),
      pointsPoolId: z.string().trim().max(80).optional().nullable(),
      colorToken: z.string().trim().max(24).optional(),
      active: z.boolean().optional().default(true),
      notes: z.string().trim().max(240).optional(),
      createdAt: z.number().finite().min(0).optional(),
    })
  ).max(60).optional().default([]),
  perks: z.array(
    z.object({
      id: z.string().trim().min(1).max(80),
      cardId: z.string().trim().min(1).max(80),
      kind: perkKindSchema.optional().default('credit'),
      title: z.string().trim().min(1).max(100),
      category: perkCategorySchema.optional().default('other'),
      valueAmount: z.number().finite().min(0).max(100_000).optional().default(0),
      targetSpendAmount: z.number().finite().min(1).max(1_000_000).optional(),
      isMonetary: z.boolean().optional().default(true),
      cadence: perkCadenceSchema.optional().default('annual_calendar'),
      multiYearInterval: z.number().finite().int().min(2).max(10).optional(),
      startDate: isoDateSchema.optional(),
      expiresAt: isoDateSchema.optional(),
      matchMode: perkMatchModeSchema.optional().default('manual_only'),
      matchKeywords: z.array(z.string().trim().max(64)).max(30).optional().default([]),
      reminderLeadDays: z.number().finite().int().min(0).max(120).optional().nullable(),
      dueDayOfMonth: z.number().finite().int().min(1).max(31).optional(),
      targetTransactionCount: z.number().finite().int().min(1).max(100).optional(),
      enabled: z.boolean().optional().default(true),
      notes: z.string().trim().max(240).optional(),
    })
  ).max(400).optional().default([]),
  usages: z.array(
    z.object({
      id: z.string().trim().min(1).max(80),
      perkId: z.string().trim().min(1).max(80),
      cardId: z.string().trim().min(1).max(80),
      periodKey: z.string().trim().min(1).max(40),
      amountUsed: z.number().finite().min(0).max(1_000_000),
      date: isoDateSchema,
      source: z.enum(['manual', 'tx_match']).optional().default('manual'),
      transactionId: z.string().trim().max(160).optional().nullable(),
      note: z.string().trim().max(200).optional(),
      createdAt: z.number().finite().min(0).optional(),
    })
  ).max(2000).optional().default([]),
  snoozes: z.record(
    z.string().trim().min(1).max(80),
    z.object({
      periodKey: z.string().trim().min(1).max(40),
      snoozedUntil: isoDateSchema,
    })
  ).refine((obj) => Object.keys(obj).length <= 400, 'Too many snooze records').optional().default({}),
  dismissedTxMatchIds: z.array(z.string().trim().min(1).max(220)).max(1000).optional().default([]),
  pointsPools: z.array(
    z.object({
      id: z.string().trim().min(1).max(80),
      name: z.string().trim().min(1).max(60),
      currency: pointsCurrencySchema.optional().default('custom'),
      balancePoints: z.number().finite().min(0).max(100_000_000),
      centsPerPoint: z.number().finite().min(0).max(25),
      ownerTag: rewardsOwnerSchema.optional(),
      updatedAt: z.number().finite().min(0).optional(),
    })
  ).max(40).optional().default([]),
  redemptions: z.array(
    z.object({
      id: z.string().trim().min(1).max(80),
      poolId: z.string().trim().min(1).max(80),
      poolNameSnapshot: z.string().trim().max(60).optional(),
      date: isoDateSchema,
      pointsSpent: z.number().finite().min(1).max(100_000_000),
      cashValueReceived: z.number().finite().min(0).max(1_000_000),
      deductedFromPool: z.boolean().optional(),
      partner: z.string().trim().max(80).optional(),
      note: z.string().trim().max(200).optional(),
      createdAt: z.number().finite().min(0).optional(),
    })
  ).max(1000).optional().default([]),
  reminderPrefs: z.object({
    leadDaysMonthly: z.number().finite().int().min(1).max(30).optional().default(7),
    leadDaysQuarterly: z.number().finite().int().min(1).max(60).optional().default(14),
    leadDaysSemiannual: z.number().finite().int().min(1).max(90).optional().default(14),
    leadDaysAnnual: z.number().finite().int().min(1).max(120).optional().default(30),
    leadDaysOneTime: z.number().finite().int().min(1).max(90).optional().default(14),
    renewalLeadDays: z.number().finite().int().min(1).max(90).optional().default(30),
    dismissedBannerDate: isoDateSchema.optional().nullable(),
  }).optional(),
  updatedAt: z.number().finite().min(0).refine(
    (ts) => ts <= Date.now() + 366 * 86_400_000,
    'updatedAt timestamp cannot be far in the future'
  ).optional().default(0),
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
  cardRewards: cardRewardsStateSchema.optional().nullable(),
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
