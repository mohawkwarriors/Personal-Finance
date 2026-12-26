import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import clsx from 'clsx';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { BACKDROP_ENTER, EXIT_FAST, SPRING_MODAL } from '../../lib/motionConfig';

export interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: any[];
  onImported: () => void;
  onOpenAddAccount?: () => void;
}

interface ParsedCsvPreview {
  headers: string[];
  rows: string[][];
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvPreview(text: string): ParsedCsvPreview {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1, 6).map(parseCsvLine);
  return { headers, rows };
}

function guessColumn(headers: string[], patterns: RegExp[]): string {
  for (const pat of patterns) {
    const found = headers.find((h) => pat.test(h));
    if (found) return found;
  }
  return '';
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  accounts,
  onImported,
  onOpenAddAccount,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [format, setFormat] = useState<'csv' | 'ofx' | 'qfx'>('csv');
  const [rawContent, setRawContent] = useState<string>('');
  const [targetAccountId, setTargetAccountId] = useState<string>(() => accounts[0]?.id || '');
  const [dateCol, setDateCol] = useState<string>('');
  const [descCol, setDescCol] = useState<string>('');
  const [amountCol, setAmountCol] = useState<string>('');
  const [invertSign, setInvertSign] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    imported: number;
    skippedDuplicates: number;
    errors?: string[];
  } | null>(null);

  const csvPreview = useMemo<ParsedCsvPreview>(() => {
    if (format !== 'csv' || !rawContent) return { headers: [], rows: [] };
    return parseCsvPreview(rawContent);
  }, [format, rawContent]);

  const effectiveAccountId =
    targetAccountId && accounts.some((a) => String(a.id) === String(targetAccountId))
      ? targetAccountId
      : accounts[0]?.id || '';

  const loadFile = (file: File) => {
    setError(null);
    setResult(null);
    if (file.size > 8 * 1024 * 1024) {
      setError('File exceeds the 8 MB limit. Split large statements into smaller files.');
      return;
    }
    const lower = file.name.toLowerCase();
    const detectedFormat: 'csv' | 'ofx' | 'qfx' = lower.endsWith('.qfx')
      ? 'qfx'
      : lower.endsWith('.ofx')
        ? 'ofx'
        : 'csv';
    setFileName(file.name);
    setFormat(detectedFormat);

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawContent(text);
      if (detectedFormat === 'csv') {
        const preview = parseCsvPreview(text);
        setDateCol(guessColumn(preview.headers, [/date/i, /posted/i, /time/i]));
        setDescCol(
          guessColumn(preview.headers, [/description/i, /merchant/i, /payee/i, /name/i, /memo/i])
        );
        setAmountCol(guessColumn(preview.headers, [/^amount$/i, /amount/i, /debit/i, /value/i]));
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleReset = () => {
    setFileName('');
    setRawContent('');
    setResult(null);
    setError(null);
    setDateCol('');
    setDescCol('');
    setAmountCol('');
    setInvertSign(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawContent || !effectiveAccountId || isSubmitting) return;
    if (format === 'csv' && (!dateCol || !descCol || !amountCol)) {
      setError('Select Date, Description, and Amount columns before importing.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const selectedAcc = accounts.find((a) => String(a.id) === String(effectiveAccountId));
      const payload =
        format !== 'csv'
          ? {
              accountId: effectiveAccountId,
              accountName: selectedAcc?.name,
              format,
              content: rawContent,
              invertSign,
            }
          : {
              accountId: effectiveAccountId,
              accountName: selectedAcc?.name,
              format: 'csv',
              content: rawContent,
              columnMapping: {
                date: dateCol,
                description: descCol,
                amount: amountCol,
              },
              invertSign,
            };

      const res = await fetch('/api/transactions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || `Import failed (HTTP ${res.status}).`);
        return;
      }
      setResult({
        imported: Number(data?.imported ?? 0),
        skippedDuplicates: Number(data?.skippedDuplicates ?? 0),
        errors: Array.isArray(data?.errors) ? data.errors : undefined,
      });
      onImported();
    } catch {
      setError('Network error while importing transactions.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={modalRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: EXIT_FAST }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Import CSV, OFX, or QFX Transactions"
          className="fixed inset-0 z-[98] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
            exit={{ opacity: 0, scale: 0.97, y: 6, transition: EXIT_FAST }}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] flex flex-col bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] shadow-2xl overflow-hidden text-[var(--pf-ink)]"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--pf-border)] flex items-start justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/25 text-[var(--pf-accent-ink)] flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] truncate">
                    Import Transactions (CSV / OFX / QFX)
                  </h2>
                  <p className="text-[11px] text-[var(--pf-ink-sec)]">
                    Duplicates are automatically detected and skipped before writing to SQLite.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close import modal"
                className="p-2 rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="pf-csv-import-form"
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 card-scroll-container"
            >
              {/* Target Account Selector */}
              <div className="space-y-1.5">
                <label htmlFor="csv-target-account" className="block text-xs font-medium text-[var(--pf-ink)]">
                  Target Account
                </label>
                {accounts.length === 0 ? (
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-xs text-[var(--pf-ochre-ink)] flex flex-wrap items-center justify-between gap-2">
                    <span>Create a manual account first so imported transactions have a home.</span>
                    {onOpenAddAccount && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAddAccount();
                        }}
                        className="px-3 py-1 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>Add Account</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <select
                    id="csv-target-account"
                    value={effectiveAccountId}
                    onChange={(e) => setTargetAccountId(e.target.value)}
                    className="w-full px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}{acc.orgName ? ` — ${acc.orgName}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) loadFile(file);
                }}
                className={clsx(
                  'p-5 rounded-[var(--pf-radius-sm)] border-2 border-dashed text-center transition-colors space-y-2',
                  isDragging
                    ? 'border-[var(--pf-accent)] bg-[var(--pf-accent-bg)]/40'
                    : 'border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)]/40'
                )}
              >
                <FileSpreadsheet className="w-7 h-7 mx-auto text-[var(--pf-accent-ink)]" />
                {fileName ? (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[var(--pf-ink)] truncate">
                      {fileName} <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] ml-1">{format}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="text-[11px] text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
                    >
                      Choose a different file
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="text-xs font-medium text-[var(--pf-ink)]">
                      Drag &amp; drop a <code>.csv</code>, <code>.ofx</code>, or <code>.qfx</code> statement here
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="pf-pressable px-3 py-1.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] hover:bg-[var(--pf-active-bg)] cursor-pointer"
                    >
                      Browse File
                    </button>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.ofx,.qfx,text/csv,application/x-ofx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) loadFile(file);
                  }}
                />
              </div>

              {/* CSV Column Mapping & Preview */}
              {format === 'csv' && csvPreview.headers.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="csv-col-date" className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Date Column
                      </label>
                      <select
                        id="csv-col-date"
                        value={dateCol}
                        onChange={(e) => setDateCol(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs text-[var(--pf-ink)]"
                      >
                        <option value="">Select…</option>
                        {csvPreview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="csv-col-desc" className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Description / Merchant
                      </label>
                      <select
                        id="csv-col-desc"
                        value={descCol}
                        onChange={(e) => setDescCol(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs text-[var(--pf-ink)]"
                      >
                        <option value="">Select…</option>
                        {csvPreview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="csv-col-amount" className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Amount Column
                      </label>
                      <select
                        id="csv-col-amount"
                        value={amountCol}
                        onChange={(e) => setAmountCol(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs text-[var(--pf-ink)]"
                      >
                        <option value="">Select…</option>
                        {csvPreview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Sample Rows Preview */}
                  <div className="rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] overflow-x-auto no-scrollbar">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)]">
                        <tr>
                          {csvPreview.headers.slice(0, 5).map((h) => (
                            <th key={h} className="px-2.5 py-1.5 font-semibold whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--pf-border)]">
                        {csvPreview.rows.map((row, ri) => (
                          <tr key={ri} className="text-[var(--pf-ink)]">
                            {csvPreview.headers.slice(0, 5).map((_, ci) => (
                              <td key={ci} className="px-2.5 py-1.5 whitespace-nowrap max-w-[160px] truncate">
                                {row[ci] ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sign Inversion Toggle */}
              {rawContent && (
                <label className="inline-flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={invertSign}
                    onChange={(e) => setInvertSign(e.target.checked)}
                    className="accent-[var(--pf-accent)]"
                  />
                  <span>Invert signs (check if expenses appear as positive numbers in your file)</span>
                </label>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/35 text-xs text-[var(--pf-neg-ink)] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {result && (
                <div
                  role="status"
                  className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/35 text-xs text-[var(--pf-pos-ink)] space-y-1"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Imported {result.imported} {result.imported === 1 ? 'transaction' : 'transactions'}
                      {result.skippedDuplicates > 0 ? ` · ${result.skippedDuplicates} duplicates skipped` : ''}
                    </span>
                  </div>
                  {result.errors && result.errors.length > 0 && (
                    <div className="text-[11px] text-[var(--pf-ochre-ink)] pl-6">
                      {result.errors.slice(0, 3).join(' · ')}
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/35 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                form="pf-csv-import-form"
                disabled={!rawContent || !effectiveAccountId || isSubmitting}
                className="pf-pressable px-4 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-accent)] text-[var(--pf-on-accent)] hover:opacity-90 disabled:opacity-45 cursor-pointer inline-flex items-center gap-1.5"
              >
                {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{isSubmitting ? 'Importing…' : 'Import Transactions'}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
