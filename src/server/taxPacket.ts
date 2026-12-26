import { eq, and, gte, lte } from 'drizzle-orm';
import { db } from '../db';
import { appSettings, transactions } from '../db/schema';
import { listReceiptAttachments, readDecryptedReceipt, sanitizeReceiptFilename } from './receipts';

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  // Guard against spreadsheet formula injection (=, +, -, @) while keeping negative numbers clean
  const needsFormulaNeutralize = /^[=+@\t\r]/.test(str) || (/^-/.test(str) && !/^-\d+(\.\d+)?$/.test(str));
  const safe = needsFormulaNeutralize ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function toCsvLine(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(',') + '\n';
}

export async function buildTaxPacketEntries(year: number): Promise<{
  files: { name: string; data: Buffer }[];
  summary: { year: number; transactionCount: number; receiptCount: number };
}> {
  const startDate = `${year}-01-01`;
  const endDate = `${year}-12-31`;

  const [txRows, settingsRows, receipts] = await Promise.all([
    db
      .select()
      .from(transactions)
      .where(and(gte(transactions.date, startDate), lte(transactions.date, endDate))),
    db.select().from(appSettings),
    listReceiptAttachments(),
  ]);

  const settingsMap = new Map<string, string>();
  for (const r of settingsRows) settingsMap.set(r.key, r.value);

  const files: { name: string; data: Buffer }[] = [];

  // 1. Categorized transactions CSV for the requested tax year
  txRows.sort((a, b) => a.date.localeCompare(b.date));
  let txCsv = toCsvLine(['Date', 'Account', 'Description', 'Category', 'Status', 'Amount']);
  for (const tx of txRows) {
    txCsv += toCsvLine([
      tx.date,
      tx.accountName,
      tx.description,
      tx.category || 'Needs Review',
      tx.status,
      Number(tx.amount).toFixed(2),
    ]);
  }
  files.push({ name: `spending_${year}.csv`, data: Buffer.from(txCsv, 'utf8') });

  // 2. Schedule E rental summary CSV if rental data exists
  try {
    const propsRaw = settingsMap.get('rental_properties');
    const expRaw = settingsMap.get('rental_expenses');
    const upgRaw = settingsMap.get('rental_upgrades');
    const properties = propsRaw ? JSON.parse(propsRaw) : [];
    const expenses = expRaw ? JSON.parse(expRaw) : [];
    const upgrades = upgRaw ? JSON.parse(upgRaw) : [];

    if (Array.isArray(properties) && properties.length > 0) {
      let rentalCsv = toCsvLine(['Section', 'Property', 'Date', 'Category', 'Description', 'Amount']);
      for (const p of properties) {
        rentalCsv += toCsvLine([
          'Property',
          p?.name || p?.id || 'Rental',
          '',
          'Asset Info',
          `Purchase Price: ${p?.purchasePrice ?? ''} | Value: ${p?.currentValue ?? ''}`,
          Number(p?.currentValue || 0).toFixed(2),
        ]);
      }
      if (Array.isArray(expenses)) {
        for (const e of expenses) {
          const d = String(e?.date || '');
          if (d && !d.startsWith(`${year}-`)) continue;
          rentalCsv += toCsvLine([
            'Expense',
            e?.propertyId || '',
            d,
            e?.category || 'Rental Expense',
            e?.description || e?.name || '',
            Number(e?.amount || 0).toFixed(2),
          ]);
        }
      }
      if (Array.isArray(upgrades)) {
        for (const u of upgrades) {
          const d = String(u?.date || '');
          if (d && !d.startsWith(`${year}-`)) continue;
          rentalCsv += toCsvLine([
            'Capital Upgrade',
            u?.propertyId || '',
            d,
            u?.category || u?.macrsClass || 'Upgrade',
            u?.description || u?.title || '',
            Number(u?.cost || u?.amount || 0).toFixed(2),
          ]);
        }
      }
      files.push({ name: `schedule_e_rental_${year}.csv`, data: Buffer.from(rentalCsv, 'utf8') });
    }
  } catch {
    // skip malformed rental settings
  }

  // 3. Zakat summary CSV if configured
  try {
    const zakatRaw = settingsMap.get('zakat_settings');
    if (zakatRaw) {
      const zakat = JSON.parse(zakatRaw);
      const years = Array.isArray(zakat?.years) ? zakat.years : [];
      const matching = years.filter((y: any) => {
        const label = String(y?.year || y?.gregorianYear || y?.hawlEndDate || '');
        return label.includes(String(year));
      });
      const rowsToExport = matching.length > 0 ? matching : years;
      if (rowsToExport.length > 0) {
        let zakatCsv = toCsvLine(['Year', 'Status', 'Total Zakatable', 'Nisab', 'Zakat Due', 'Paid Total', 'Hawl End']);
        for (const y of rowsToExport) {
          const paidSum = Array.isArray(y?.payments)
            ? y.payments.reduce((acc: number, p: any) => acc + (Number(p?.amount) || 0), 0)
            : Number(y?.amountPaid || 0);
          zakatCsv += toCsvLine([
            y?.label || y?.year || year,
            y?.isLocked ? 'Locked' : 'Draft',
            Number(y?.snapshot?.netZakatableWealth ?? y?.netZakatableWealth ?? 0).toFixed(2),
            Number(y?.snapshot?.nisabThreshold ?? y?.nisabThreshold ?? 0).toFixed(2),
            Number(y?.snapshot?.zakatDue ?? y?.zakatDue ?? 0).toFixed(2),
            paidSum.toFixed(2),
            y?.hawlEndDate || '',
          ]);
        }
        files.push({ name: `zakat_summary_${year}.csv`, data: Buffer.from(zakatCsv, 'utf8') });
      }
    }
  } catch {
    // skip malformed zakat settings
  }

  // 4. Decrypted receipt attachments uploaded in the requested year
  let receiptCount = 0;
  for (const meta of receipts) {
    const uploadedYear = new Date(meta.createdAt).getUTCFullYear();
    if (uploadedYear !== year) continue;
    try {
      const decrypted = await readDecryptedReceipt(meta.id);
      if (!decrypted) continue;
      const safeName = sanitizeReceiptFilename(meta.filename);
      files.push({
        name: `receipts/${year}/${meta.id.slice(0, 8)}_${safeName}`,
        data: decrypted.bytes,
      });
      receiptCount += 1;
    } catch {
      // skip unreadable receipt
    }
  }

  return {
    files,
    summary: {
      year,
      transactionCount: txRows.length,
      receiptCount,
    },
  };
}
