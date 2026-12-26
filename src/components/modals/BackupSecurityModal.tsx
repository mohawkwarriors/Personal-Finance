import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  DatabaseBackup,
  ShieldCheck,
  Download,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileArchive,
  History,
} from 'lucide-react';
import clsx from 'clsx';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { BACKDROP_ENTER, EXIT_FAST, SPRING_MODAL } from '../../lib/motionConfig';

export interface BackupSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BackupEntry {
  filename: string;
  sizeBytes?: number;
  createdAt?: string | number;
}

interface AuditLogEntry {
  id: string | number;
  eventType?: string;
  event_type?: string;
  actor?: string | null;
  ip?: string | null;
  detail?: string | null;
  detailJson?: string | null;
  detail_json?: string | null;
  createdAt?: number | string;
  created_at?: number | string;
}

function fmtSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtWhen(raw?: string | number): string {
  if (!raw) return '—';
  const d = new Date(typeof raw === 'number' && raw < 1e12 ? raw * 1000 : raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const BackupSecurityModal: React.FC<BackupSecurityModalProps> = ({ isOpen, onClose }) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const [activeTab, setActiveTab] = useState<'backups' | 'audit'>('backups');
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [encryptionConfigured, setEncryptionConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [verifyingFile, setVerifyingFile] = useState<string | null>(null);
  const [confirmingRestoreFile, setConfirmingRestoreFile] = useState<string | null>(null);
  const [restoringFile, setRestoringFile] = useState<string | null>(null);
  const [taxYear, setTaxYear] = useState<number>(() => new Date().getFullYear());
  const [notice, setNotice] = useState<{ message: string; tone: 'ok' | 'err' } | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [bRes, aRes] = await Promise.all([
        fetch('/api/backup/list', { signal }),
        fetch('/api/audit-logs?limit=100', { signal }),
      ]);
      if (bRes.ok) {
        const data = await bRes.json().catch(() => null);
        if (typeof data?.encryptionConfigured === 'boolean') {
          setEncryptionConfigured(data.encryptionConfigured);
        }
        const list = Array.isArray(data) ? data : Array.isArray(data?.backups) ? data.backups : [];
        setBackups(list);
      } else if (bRes.status === 404) {
        setBackups([]);
      }
      if (aRes.ok) {
        const data = await aRes.json().catch(() => null);
        const list = Array.isArray(data) ? data : Array.isArray(data?.logs) ? data.logs : [];
        setAuditLogs(list);
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        setNotice({ message: 'Could not reach backup or audit log endpoints.', tone: 'err' });
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    setConfirmingRestoreFile(null);
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [isOpen, loadData]);

  const handleCreateBackup = async () => {
    if (creating) return;
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/backup', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({
          message:
            data?.error ||
            'Encrypted backups require BACKUP_ENCRYPTION_KEY or APP_ENCRYPTION_KEY configured on the server.',
          tone: 'err',
        });
        return;
      }
      setNotice({
        message: data?.filename
          ? `Created encrypted backup ${data.filename}.`
          : 'Encrypted backup created cleanly.',
        tone: 'ok',
      });
      await loadData();
    } catch {
      setNotice({ message: 'Network error while creating backup.', tone: 'err' });
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyBackup = async (filename: string) => {
    if (verifyingFile) return;
    setVerifyingFile(filename);
    setNotice(null);
    try {
      const res = await fetch('/api/backup/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && (data?.ok || data?.valid || data?.integrityCheck === 'ok')) {
        const tablesNote = typeof data?.tables === 'number' ? ` (${data.tables} tables)` : '';
        setNotice({
          message: `${filename} passed decryption & SQLite integrity check${tablesNote}.`,
          tone: 'ok',
        });
      } else {
        setNotice({
          message: data?.error || `Integrity check failed for ${filename}.`,
          tone: 'err',
        });
      }
    } catch {
      setNotice({ message: `Network error verifying ${filename}.`, tone: 'err' });
    } finally {
      setVerifyingFile(null);
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    if (restoringFile) return;
    setRestoringFile(filename);
    setConfirmingRestoreFile(null);
    setNotice(null);
    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, confirm: 'RESTORE_DATABASE' }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setNotice({
          message:
            data.message ||
            `Restored ${filename}. Restart the server container to reload all cached handles.`,
          tone: 'ok',
        });
        await loadData();
      } else {
        setNotice({ message: data?.error || `Restore failed for ${filename}.`, tone: 'err' });
      }
    } catch {
      setNotice({ message: `Network error restoring ${filename}.`, tone: 'err' });
    } finally {
      setRestoringFile(null);
    }
  };

  if (typeof document === 'undefined') return null;

  const yearChoices = [0, 1, 2, 3].map((delta) => new Date().getFullYear() - delta);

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
          aria-label="Backups, Audit Log and CPA Tax Packet"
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
                <div className="w-9 h-9 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 text-[var(--pf-pos-ink)] flex items-center justify-center shrink-0">
                  <DatabaseBackup className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] truncate">
                    Backups, Audit Log &amp; Tax Packet
                  </h2>
                  <p className="text-[11px] text-[var(--pf-ink-sec)]">
                    AES-256-GCM encrypted SQLite snapshots, integrity verification &amp; security audit trail.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close backups modal"
                className="p-2 rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-4 sm:px-5 py-2 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('backups')}
                className={clsx(
                  'px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  activeTab === 'backups'
                    ? 'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] font-semibold'
                    : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] border border-transparent'
                )}
              >
                <DatabaseBackup className="w-3.5 h-3.5" />
                <span>Encrypted Backups ({backups.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={clsx(
                  'px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  activeTab === 'audit'
                    ? 'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] font-semibold'
                    : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] border border-transparent'
                )}
              >
                <History className="w-3.5 h-3.5" />
                <span>Audit Log ({auditLogs.length})</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 card-scroll-container">
              {notice && (
                <div
                  role={notice.tone === 'err' ? 'alert' : 'status'}
                  className={clsx(
                    'p-3 rounded-[var(--pf-radius-sm)] border text-xs flex items-center gap-2',
                    notice.tone === 'err'
                      ? 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/35 text-[var(--pf-neg-ink)]'
                      : 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)]'
                  )}
                >
                  {notice.tone === 'err' ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{notice.message}</span>
                </div>
              )}

              {activeTab === 'backups' ? (
                <>
                  {!encryptionConfigured && (
                    <div
                      role="alert"
                      className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/35 text-xs text-[var(--pf-ochre-ink)] flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Server encryption key is not configured. Set <code>DATABASE_ENCRYPTION_KEY</code> to create or restore encrypted backups.
                      </span>
                    </div>
                  )}

                  {/* Action Row: Create Backup & Export CPA Tax Packet */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] space-y-2">
                      <div className="text-xs font-semibold text-[var(--pf-ink)]">Vault Snapshot</div>
                      <p className="text-[11px] text-[var(--pf-ink-sec)]">
                        Atomic <code>VACUUM INTO</code> SQLite copy encrypted with AES-256-GCM.
                      </p>
                      <button
                        type="button"
                        onClick={handleCreateBackup}
                        disabled={creating || !encryptionConfigured}
                        className="pf-pressable px-3.5 py-1.5 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {creating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <DatabaseBackup className="w-3.5 h-3.5" />}
                        <span>{creating ? 'Creating…' : 'Create Encrypted Backup'}</span>
                      </button>
                    </div>

                    <div className="p-3.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] space-y-2">
                      <div className="text-xs font-semibold text-[var(--pf-ink)]">CPA / Tax Packet ZIP</div>
                      <p className="text-[11px] text-[var(--pf-ink-sec)]">
                        Bundles categorized spend CSV, Schedule E, Zakat &amp; receipts.
                      </p>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Tax packet year"
                          value={taxYear}
                          onChange={(e) => setTaxYear(Number(e.target.value))}
                          className="px-2.5 py-1.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums text-[var(--pf-ink)]"
                        >
                          {yearChoices.map((yr) => (
                            <option key={yr} value={yr}>{yr}</option>
                          ))}
                        </select>
                        <a
                          href={`/api/export/tax-packet?year=${taxYear}`}
                          download={`tax-packet-${taxYear}.zip`}
                          className="pf-pressable px-3 py-1.5 rounded-full bg-[var(--pf-pos)] text-[var(--pf-on-pos)] text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileArchive className="w-3.5 h-3.5" />
                          <span>Export ZIP</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Backup Files List */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                        Stored Encrypted Backups
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadData()}
                        className="text-[11px] text-[var(--pf-accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={clsx('w-3 h-3', loading && 'animate-spin')} />
                        <span>Refresh</span>
                      </button>
                    </div>
                    {loading && backups.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[var(--pf-ink-muted)]">Loading backups…</div>
                    ) : backups.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[var(--pf-ink-muted)] border border-dashed border-[var(--pf-border-strong)] rounded-[var(--pf-radius-sm)]">
                        No encrypted backups stored yet. Click <strong>Create Encrypted Backup</strong> above.
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-sm)] overflow-hidden">
                        {backups.map((b) => (
                          <div
                            key={b.filename}
                            className="px-3 py-2.5 bg-[var(--pf-surface-alt)]/35 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-medium text-[var(--pf-ink)] truncate">{b.filename}</div>
                              <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                                {fmtSize(b.sizeBytes)} · {fmtWhen(b.createdAt)}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={verifyingFile === b.filename}
                                onClick={() => void handleVerifyBackup(b.filename)}
                                className="px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] font-medium text-[var(--pf-ink)] hover:bg-[var(--pf-active-bg)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <ShieldCheck className="w-3 h-3 text-[var(--pf-pos-ink)]" />
                                <span>{verifyingFile === b.filename ? 'Checking…' : 'Verify'}</span>
                              </button>
                              <a
                                href={`/api/backup/download/${encodeURIComponent(b.filename)}`}
                                download={b.filename}
                                className="px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] font-medium text-[var(--pf-ink)] hover:bg-[var(--pf-active-bg)] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download</span>
                              </a>
                              {confirmingRestoreFile === b.filename ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={restoringFile === b.filename}
                                    onClick={() => void handleRestoreBackup(b.filename)}
                                    className="px-2.5 py-1 rounded-full bg-[var(--pf-neg)] text-[var(--pf-on-neg)] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {restoringFile === b.filename ? 'Restoring…' : 'Confirm Restore'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmingRestoreFile(null)}
                                    className="px-2 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-sec)] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!encryptionConfigured || restoringFile !== null}
                                  onClick={() => setConfirmingRestoreFile(b.filename)}
                                  className="px-2.5 py-1 rounded-full bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-[11px] font-medium text-[var(--pf-ochre-ink)] hover:opacity-90 cursor-pointer disabled:opacity-45"
                                >
                                  Restore
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  {loading && auditLogs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--pf-ink-muted)]">Loading audit trail…</div>
                  ) : auditLogs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--pf-ink-muted)] border border-dashed border-[var(--pf-border-strong)] rounded-[var(--pf-radius-sm)]">
                      No security or mutation audit events recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-sm)] overflow-hidden">
                      {auditLogs.map((log) => {
                        const evt = log.eventType || log.event_type || 'event';
                        const ts = log.createdAt ?? log.created_at;
                        const detail = log.detail ?? log.detailJson ?? log.detail_json;
                        const detailStr =
                          typeof detail === 'string'
                            ? detail
                            : detail != null
                              ? (() => {
                                  try {
                                    return JSON.stringify(detail);
                                  } catch {
                                    return String(detail);
                                  }
                                })()
                              : '';
                        return (
                          <div key={log.id} className="px-3 py-2 bg-[var(--pf-surface-alt)]/30 flex items-start justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-mono font-semibold text-[var(--pf-ink)] truncate">{evt}</div>
                              <div className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                                {[log.actor || 'local', log.ip].filter(Boolean).join(' · ')}
                                {detailStr ? ` · ${detailStr.slice(0, 100)}` : ''}
                              </div>
                            </div>
                            <span className="text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums whitespace-nowrap shrink-0">
                              {fmtWhen(ts)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/35 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] hover:bg-[var(--pf-active-bg)] cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
