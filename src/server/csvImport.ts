import crypto from 'crypto';

export interface ParsedImportRow {
  date: string; // YYYY-MM-DD
  amount: number; // Negative expense, positive inflow
  description: string;
  category?: string;
  externalId?: string;
  status?: 'POSTED' | 'PENDING';
}

export interface CsvColumnMapping {
  date: string | number;
  description: string | number;
  amount?: string | number;
  debit?: string | number;
  credit?: string | number;
  category?: string | number;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes, and CRLF/LF newlines.
 */
export function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, ''); // strip UTF-8 BOM
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function normalizeImportDate(raw: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) {
    const yyyy = m[1];
    const mm = m[2].padStart(2, '0');
    const dd = m[3].padStart(2, '0');
    const d = Number(dd);
    const mo = Number(mm);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${yyyy}-${mm}-${dd}`;
    return null;
  }

  // OFX date: YYYYMMDD...
  m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
  if (m) {
    const yyyy = m[1];
    const mm = m[2];
    const dd = m[3];
    const d = Number(dd);
    const mo = Number(mm);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${yyyy}-${mm}-${dd}`;
    return null;
  }

  // MM/DD/YYYY or MM-DD-YYYY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (m) {
    const mm = m[1].padStart(2, '0');
    const dd = m[2].padStart(2, '0');
    const yyyy = m[3];
    const d = Number(dd);
    const mo = Number(mm);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${yyyy}-${mm}-${dd}`;
    return null;
  }

  // Fallback JS date parse
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export function parseImportAmount(raw: string): number | null {
  let s = String(raw || '').trim();
  if (!s) return null;

  let negative = false;
  if (/^\((.+)\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }
  // Remove currency symbols, commas, spaces
  s = s.replace(/[$,\s]/g, '');
  if (!s) return null;
  const num = Number(s);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

function findColumnIndex(headers: string[], spec: string | number | undefined): number {
  if (spec === undefined) return -1;
  if (typeof spec === 'number') return spec >= 0 && spec < headers.length ? spec : -1;
  const lower = spec.trim().toLowerCase();
  return headers.findIndex((h) => h.toLowerCase() === lower);
}

function autoDetectColumnIndex(headers: string[], patterns: RegExp[]): number {
  for (const re of patterns) {
    const idx = headers.findIndex((h) => re.test(h.trim()));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseCsvTransactions(
  content: string,
  mapping?: CsvColumnMapping
): { rows: ParsedImportRow[]; errors: string[] } {
  const table = parseCsvRows(content);
  if (table.length < 2) {
    return { rows: [], errors: ['CSV file must contain a header row and at least one transaction row.'] };
  }

  const headers = table[0];
  const dateIdx = mapping
    ? findColumnIndex(headers, mapping.date)
    : autoDetectColumnIndex(headers, [/^transaction\s*date$/i, /^post(?:ed)?\s*date$/i, /\bdate\b/i]);
  const descIdx = mapping
    ? findColumnIndex(headers, mapping.description)
    : autoDetectColumnIndex(headers, [/^description$/i, /^merchant$/i, /^payee$/i, /^name$/i, /\bdesc|memo|payee|merchant\b/i]);
  const amtIdx = mapping
    ? findColumnIndex(headers, mapping.amount)
    : autoDetectColumnIndex(headers, [/^amount$/i, /^amt$/i, /\bamount\b/i]);
  const debitIdx = mapping
    ? findColumnIndex(headers, mapping.debit)
    : autoDetectColumnIndex(headers, [/^debit$/i, /^outflow$/i, /^withdrawal$/i]);
  const creditIdx = mapping
    ? findColumnIndex(headers, mapping.credit)
    : autoDetectColumnIndex(headers, [/^credit$/i, /^inflow$/i, /^deposit$/i]);
  const catIdx = mapping
    ? findColumnIndex(headers, mapping.category)
    : autoDetectColumnIndex(headers, [/^category$/i, /\bcategory\b/i]);

  if (dateIdx < 0) {
    return { rows: [], errors: ['Could not locate a Date column. Please provide columnMapping.date.'] };
  }
  if (descIdx < 0) {
    return { rows: [], errors: ['Could not locate a Description column. Please provide columnMapping.description.'] };
  }
  if (amtIdx < 0 && debitIdx < 0 && creditIdx < 0) {
    return { rows: [], errors: ['Could not locate Amount (or Debit/Credit) columns.'] };
  }

  const rows: ParsedImportRow[] = [];
  const errors: string[] = [];

  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const date = normalizeImportDate(r[dateIdx] || '');
    const description = (r[descIdx] || '').trim();
    if (!date) {
      errors.push(`Row ${i + 1}: invalid date "${r[dateIdx] || ''}"`);
      continue;
    }
    if (!description) {
      errors.push(`Row ${i + 1}: empty description`);
      continue;
    }

    let amount: number | null = null;
    if (amtIdx >= 0 && (r[amtIdx] || '').trim() !== '') {
      amount = parseImportAmount(r[amtIdx]);
    } else {
      const debit = debitIdx >= 0 ? parseImportAmount(r[debitIdx]) : null;
      const credit = creditIdx >= 0 ? parseImportAmount(r[creditIdx]) : null;
      if (debit !== null && debit !== 0) {
        amount = -Math.abs(debit);
      } else if (credit !== null && credit !== 0) {
        amount = Math.abs(credit);
      }
    }

    if (amount === null || !Number.isFinite(amount)) {
      errors.push(`Row ${i + 1}: invalid amount`);
      continue;
    }

    const category = catIdx >= 0 && r[catIdx] ? r[catIdx].trim() : undefined;
    rows.push({
      date,
      amount,
      description: description.slice(0, 300),
      category,
      status: 'POSTED',
    });
  }

  return { rows, errors: errors.slice(0, 50) };
}

function extractOfxTag(block: string, tag: string): string | null {
  const xmlRe = new RegExp(`<${tag}>([^<\\r\\n]+)</${tag}>`, 'i');
  const mXml = xmlRe.exec(block);
  if (mXml) return mXml[1].trim();

  const sgmlRe = new RegExp(`<${tag}>([^\\r\\n<]+)`, 'i');
  const mSgml = sgmlRe.exec(block);
  if (mSgml) return mSgml[1].trim();
  return null;
}

/**
 * Parses both SGML (OFX 1.x / QFX) and XML (OFX 2.x) `<STMTTRN>` transaction blocks.
 */
export function parseOfxTransactions(content: string): { rows: ParsedImportRow[]; errors: string[] } {
  const rows: ParsedImportRow[] = [];
  const errors: string[] = [];

  const parts = content.split(/<STMTTRN>/i).slice(1);
  if (parts.length === 0) {
    return { rows: [], errors: ['No <STMTTRN> transactions found in OFX/QFX payload.'] };
  }

  for (let i = 0; i < parts.length; i++) {
    const endIdx = parts[i].search(/<\/STMTTRN>/i);
    const block = endIdx >= 0 ? parts[i].slice(0, endIdx) : parts[i];

    const dtPosted = extractOfxTag(block, 'DTPOSTED') || extractOfxTag(block, 'DTUSER');
    const trnAmt = extractOfxTag(block, 'TRNAMT');
    const name = extractOfxTag(block, 'NAME') || '';
    const memo = extractOfxTag(block, 'MEMO') || '';
    const fitId = extractOfxTag(block, 'FITID') || undefined;

    const date = dtPosted ? normalizeImportDate(dtPosted) : null;
    const amount = trnAmt ? parseImportAmount(trnAmt) : null;
    const description = (name && memo && !memo.toLowerCase().includes(name.toLowerCase())
      ? `${name} - ${memo}`
      : name || memo || 'Imported Transaction'
    ).trim();

    if (!date) {
      errors.push(`Transaction ${i + 1}: missing or invalid DTPOSTED`);
      continue;
    }
    if (amount === null || !Number.isFinite(amount)) {
      errors.push(`Transaction ${i + 1}: missing or invalid TRNAMT`);
      continue;
    }

    rows.push({
      date,
      amount,
      description: description.slice(0, 300),
      externalId: fitId,
      status: 'POSTED',
    });
  }

  return { rows, errors: errors.slice(0, 50) };
}

export function normalizeNameForDedup(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function buildImportDedupKey(
  accountId: string,
  date: string,
  amount: number,
  description: string
): string {
  const cents = Math.round(amount * 100);
  const normName = normalizeNameForDedup(description);
  return `${accountId}|${date}|${cents}|${normName}`;
}

export function buildDeterministicImportId(
  accountId: string,
  row: ParsedImportRow,
  occurrenceIndex: number
): string {
  if (row.externalId) {
    const hash = crypto
      .createHash('sha256')
      .update(`${accountId}:fitid:${row.externalId}`, 'utf8')
      .digest('hex')
      .slice(0, 20);
    return `imp_${hash}`;
  }
  const hash = crypto
    .createHash('sha256')
    .update(
      `${accountId}:${row.date}:${Math.round(row.amount * 100)}:${normalizeNameForDedup(row.description)}:${occurrenceIndex}`,
      'utf8'
    )
    .digest('hex')
    .slice(0, 20);
  return `imp_${hash}`;
}
