import { describe, expect, it } from 'vitest';
import {
  accountSettingsSchema,
  backupRestoreSchema,
  backupVerifySchema,
  manualAccountCreateSchema,
  manualAccountUpdateSchema,
  receiptUploadJsonSchema,
  transactionImportSchema,
  transactionSplitsPutSchema,
  validateBody,
} from '../validation';
import {
  buildDeterministicImportId,
  buildImportDedupKey,
  normalizeImportDate,
  parseCsvRows,
  parseCsvTransactions,
  parseImportAmount,
  parseOfxTransactions,
} from '../csvImport';
import { detectAllowedReceiptMime, sanitizeReceiptFilename } from '../receipts';
import { validateSplitSum } from '../splits';

describe('Zod validation schemas', () => {
  it('validates manual account creation and rejects NaN, bad kind, or bad date', () => {
    const ok = manualAccountCreateSchema.safeParse({
      name: 'Primary Residence',
      balance: '650000',
      manualKind: 'real_estate',
      currency: 'USD',
      valuationDate: '2026-12-25',
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.balance).toBe(650000);

    expect(
      manualAccountCreateSchema.safeParse({
        name: 'Bad',
        balance: 'not-a-number',
        manualKind: 'cash',
      }).success
    ).toBe(false);

    expect(
      manualAccountCreateSchema.safeParse({
        name: 'Bad',
        balance: 100,
        manualKind: 'invalid_kind',
      }).success
    ).toBe(false);

    expect(
      manualAccountCreateSchema.safeParse({
        name: 'Bad',
        balance: 100,
        manualKind: 'cash',
        valuationDate: '12/25/2026',
      }).success
    ).toBe(false);

    expect(manualAccountUpdateSchema.safeParse({ balance: 1234.56 }).success).toBe(true);
  });

  it('validates transaction splits schema and rejects single-part or non-positive splits', () => {
    expect(
      transactionSplitsPutSchema.safeParse({
        splits: [
          { category: 'Groceries', amount: 80 },
          { category: 'Shopping', amount: 20, note: 'Household supplies' },
        ],
      }).success
    ).toBe(true);

    expect(
      transactionSplitsPutSchema.safeParse({
        splits: [{ category: 'Groceries', amount: 100 }],
      }).success
    ).toBe(false);

    expect(
      transactionSplitsPutSchema.safeParse({
        splits: [
          { category: 'Groceries', amount: 100 },
          { category: 'Shopping', amount: -5 },
        ],
      }).success
    ).toBe(false);
  });

  it('enforces strict backup filename regex and restore confirmation literal', () => {
    expect(backupVerifySchema.safeParse({ filename: 'backup_1766700000000.db.enc' }).success).toBe(true);
    expect(backupVerifySchema.safeParse({ filename: '../secret.db.enc' }).success).toBe(false);
    expect(backupVerifySchema.safeParse({ filename: 'backup_123.db' }).success).toBe(false);

    expect(
      backupRestoreSchema.safeParse({
        filename: 'backup_1766700000000.db.enc',
        confirm: 'RESTORE_DATABASE',
      }).success
    ).toBe(true);
    expect(
      backupRestoreSchema.safeParse({
        filename: 'backup_1766700000000.db.enc',
        confirm: 'yes',
      }).success
    ).toBe(false);
  });

  it('rejects malformed import, receipt, and account settings payloads', () => {
    expect(
      transactionImportSchema.safeParse({
        accountId: 'acc_1',
        format: 'xml',
        content: 'data',
      }).success
    ).toBe(false);

    expect(
      transactionImportSchema.safeParse({
        accountId: 'acc_1',
        format: 'csv',
        content: '',
      }).success
    ).toBe(false);

    expect(
      receiptUploadJsonSchema.safeParse({
        filename: '',
        dataBase64: 'abc',
      }).success
    ).toBe(false);

    expect(
      accountSettingsSchema.safeParse({
        emergencyFundConfig: { mode: 'custom', targetMonths: 99 },
      }).success
    ).toBe(false);
  });

  it('validateBody middleware strips __proto__/constructor/prototype and rejects invalid payloads with 400', () => {
    const mw = validateBody(manualAccountCreateSchema);
    let nextCalled = false;
    let status = 200;
    let payload: any = null;
    const req: any = {
      body: JSON.parse(
        '{"name":"Brokerage","balance":5000,"manualKind":"rsu_equity","__proto__":{"evil":true}}'
      ),
    };
    const res: any = {
      status: (c: number) => {
        status = c;
        return res;
      },
      json: (p: any) => {
        payload = p;
        return res;
      },
    };
    mw(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(req.body, '__proto__')).toBe(false);
    expect(req.body.name).toBe('Brokerage');

    // Invalid body returns 400
    nextCalled = false;
    req.body = { name: '', balance: 'bad', manualKind: 'cash' };
    mw(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(status).toBe(400);
    expect(typeof payload?.error).toBe('string');
  });
});

describe('Split sum check & receipt magic-byte validation', () => {
  it('accepts split sums within $0.01 and rejects mismatches', () => {
    expect(
      validateSplitSum(-125.5, [
        { category: 'Groceries', amount: 100.25 },
        { category: 'Shopping', amount: 25.25 },
      ]).valid
    ).toBe(true);

    expect(
      validateSplitSum(-100, [
        { category: 'Groceries', amount: 33.33 },
        { category: 'Dining', amount: 33.33 },
        { category: 'Other', amount: 33.33 },
      ]).valid
    ).toBe(true);

    expect(
      validateSplitSum(-100, [
        { category: 'Groceries', amount: 60 },
        { category: 'Dining', amount: 39 },
      ]).valid
    ).toBe(false);
  });

  it('detects only PDF/PNG/JPEG/WebP via magic bytes and blocks SVG/HTML/JS spoofs', () => {
    expect(detectAllowedReceiptMime(Buffer.from('%PDF-1.7\n1 0 obj\n'))).toBe('application/pdf');
    expect(
      detectAllowedReceiptMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))
    ).toBe('image/png');
    expect(
      detectAllowedReceiptMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))
    ).toBe('image/jpeg');
    expect(detectAllowedReceiptMime(Buffer.from('RIFF\x00\x00\x00\x00WEBPextra'))).toBe('image/webp');
    expect(detectAllowedReceiptMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectAllowedReceiptMime(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(detectAllowedReceiptMime(Buffer.from('short'))).toBeNull();

    expect(sanitizeReceiptFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeReceiptFilename('invoice\r\n"2026".pdf')).toBe('invoice2026.pdf');
  });
});

describe('CSV / OFX / QFX parser & dedup keys', () => {
  it('parses RFC-4180 CSV with BOM, quoted commas, escaped quotes, and Debit/Credit columns', () => {
    const csv = [
      '\uFEFFDate,Description,Amount,Category',
      '2026-12-01,"Whole Foods, ""Market""",-142.37,Groceries',
      '12/02/2026,Acme Payroll,"$3,500.00",Income',
      '2026-12-03,Coffee Shop,(6.75),Dining',
    ].join('\r\n');

    expect(parseCsvRows(csv).length).toBe(4);
    const { rows, errors } = parseCsvTransactions(csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        date: '2026-12-01',
        amount: -142.37,
        description: 'Whole Foods, "Market"',
        category: 'Groceries',
        status: 'POSTED',
      },
      {
        date: '2026-12-02',
        amount: 3500,
        description: 'Acme Payroll',
        category: 'Income',
        status: 'POSTED',
      },
      {
        date: '2026-12-03',
        amount: -6.75,
        description: 'Coffee Shop',
        category: 'Dining',
        status: 'POSTED',
      },
    ]);

    const debitCreditCsv = [
      'Posted Date,Merchant,Debit,Credit',
      '2026-12-04,Electric Utility,118.40,',
      '2026-12-05,Refund,,25.00',
    ].join('\n');
    const dc = parseCsvTransactions(debitCreditCsv);
    expect(dc.errors).toEqual([]);
    expect(dc.rows[0].amount).toBe(-118.4);
    expect(dc.rows[1].amount).toBe(25);
  });

  it('reports malformed CSV rows and missing columns cleanly', () => {
    expect(parseCsvTransactions('only-one-row').errors.length).toBeGreaterThan(0);
    expect(parseCsvTransactions('Foo,Bar\n1,2').errors.length).toBeGreaterThan(0);
    const partial = parseCsvTransactions('Date,Description,Amount\nbad-date,Shop,-10\n2026-12-01,Ok,-12.50');
    expect(partial.rows.length).toBe(1);
    expect(partial.errors.length).toBe(1);
  });

  it('parses SGML OFX 1.x / QFX <STMTTRN> blocks and generates deterministic dedup keys/IDs', () => {
    const ofx = `
      <OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
      <STMTTRN>
      <TRNTYPE>DEBIT
      <DTPOSTED>20261210120000.000[-5:EST]
      <TRNAMT>-64.99
      <FITID>TXN-001
      <NAME>TRADER JOE'S
      <MEMO>STORE #123
      </STMTTRN>
      </BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>
    `;
    const { rows, errors } = parseOfxTransactions(ofx);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0].date).toBe('2026-12-10');
    expect(rows[0].amount).toBe(-64.99);
    expect(rows[0].externalId).toBe('TXN-001');
    expect(rows[0].description).toContain("TRADER JOE'S");

    expect(normalizeImportDate('20261210')).toBe('2026-12-10');
    expect(parseImportAmount('($1,234.56)')).toBe(-1234.56);
    expect(buildImportDedupKey('acc_1', '2026-12-10', -64.99, "Trader Joe's #1")).toBe(
      buildImportDedupKey('acc_1', '2026-12-10', -64.99, 'TRADERJOES1')
    );
    expect(buildDeterministicImportId('acc_1', rows[0], 0)).toBe(
      buildDeterministicImportId('acc_1', rows[0], 9)
    );
  });
});

describe('accountSettingsSchema cardRewards support', () => {
  it('accepts valid cardRewards payloads including count-based perks and redemption snapshots', () => {
    const parsed = accountSettingsSchema.safeParse({
      cardRewards: {
        version: 1,
        cards: [{ id: 'cc_1', nickname: 'Amex Gold', annualFee: 325, anniversaryDate: '02-29', ownerTag: 'primary' }],
        perks: [
          {
            id: 'p_1',
            cardId: 'cc_1',
            title: 'Bilt Rent Day',
            cadence: 'monthly',
            dueDayOfMonth: 1,
            targetTransactionCount: 5,
            isMonetary: false,
            valueAmount: 0,
          },
        ],
        usages: [],
        pointsPools: [{ id: 'pool_1', name: 'Bilt Points', currency: 'bilt', balancePoints: 10000, centsPerPoint: 2.0 }],
        redemptions: [
          {
            id: 'red_1',
            poolId: 'pool_1',
            poolNameSnapshot: 'Bilt Points',
            deductedFromPool: true,
            date: '2026-12-10',
            pointsSpent: 5000,
            cashValueReceived: 100,
          },
        ],
        updatedAt: Date.now(),
      },
    });
    expect(parsed.success).toBe(true);
    expect((parsed.data as any)?.cardRewards?.cards?.[0]?.nickname).toBe('Amex Gold');
    expect((parsed.data as any)?.cardRewards?.redemptions?.[0]?.poolNameSnapshot).toBe('Bilt Points');
  });

  it('rejects malformed cardRewards dates, negative fees, poisoned timestamps, and out-of-range prefs', () => {
    expect(
      accountSettingsSchema.safeParse({
        cardRewards: {
          cards: [{ id: 'cc_1', nickname: 'Bad Fee', annualFee: -10 }],
          updatedAt: Date.now(),
        },
      }).success
    ).toBe(false);

    expect(
      accountSettingsSchema.safeParse({
        cardRewards: {
          cards: [{ id: 'cc_1', nickname: 'Bad Anniv', anniversaryDate: '13-45' }],
          updatedAt: Date.now(),
        },
      }).success
    ).toBe(false);

    expect(
      accountSettingsSchema.safeParse({
        cardRewards: {
          perks: [{ id: 'p1', cardId: 'cc_1', title: 'Bad Date', startDate: '2026-02-31' }],
          updatedAt: Date.now(),
        },
      }).success
    ).toBe(false);

    expect(
      accountSettingsSchema.safeParse({
        cardRewards: {
          reminderPrefs: { leadDaysMonthly: 99 },
          updatedAt: Date.now(),
        },
      }).success
    ).toBe(false);

    expect(
      accountSettingsSchema.safeParse({
        cardRewards: {
          cards: [],
          updatedAt: Date.now() + 999 * 86_400_000,
        },
      }).success
    ).toBe(false);
  });
});
