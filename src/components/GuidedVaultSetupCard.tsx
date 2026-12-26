import React from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  Upload,
  PlusCircle,
  Fingerprint,
  Users,
  ArrowRight,
} from 'lucide-react';
import clsx from 'clsx';

export interface GuidedVaultSetupCardProps {
  isSimpleFinConnected: boolean;
  hasAccounts: boolean;
  hasPasskey: boolean;
  hasCustomProfiles: boolean;
  onConnectBank: () => void;
  onImportCsv: () => void;
  onAddManualAccount: () => void;
  onOpenSecurity: () => void;
  onOpenProfiles: () => void;
}

export const GuidedVaultSetupCard: React.FC<GuidedVaultSetupCardProps> = ({
  isSimpleFinConnected,
  hasAccounts,
  hasPasskey,
  hasCustomProfiles,
  onConnectBank,
  onImportCsv,
  onAddManualAccount,
  onOpenSecurity,
  onOpenProfiles,
}) => {
  const steps = [
    {
      id: 'connect-or-import',
      done: isSimpleFinConnected || hasAccounts,
      title: 'Connect Bank Sync or Import Statements',
      description: 'Link SimpleFIN Bridge for automatic daily updates, or drop a CSV/OFX/QFX statement.',
      primaryAction: { label: 'Connect SimpleFIN', onClick: onConnectBank, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
      secondaryAction: { label: 'Import CSV / OFX', onClick: onImportCsv, icon: <Upload className="w-3.5 h-3.5" /> },
    },
    {
      id: 'manual-account',
      done: hasAccounts,
      title: 'Add a Manual Asset or Liability',
      description: 'Track real estate, vehicles, RSUs, cash reserves, or loans directly in your local SQLite vault.',
      primaryAction: { label: 'Add Manual Account', onClick: onAddManualAccount, icon: <PlusCircle className="w-3.5 h-3.5" /> },
    },
    {
      id: 'passkey',
      done: hasPasskey,
      title: 'Set Up Biometric Passkey & Backups',
      description: 'Enroll Face ID / Touch ID / Windows Hello and verify encrypted SQLite vault backups.',
      primaryAction: { label: 'Vault Security', onClick: onOpenSecurity, icon: <Fingerprint className="w-3.5 h-3.5" /> },
    },
    {
      id: 'profiles',
      done: hasCustomProfiles,
      title: 'Customize Household Owner Profiles',
      description: 'Personalize Primary, Partner, and Joint labels and payroll matching keywords locally.',
      primaryAction: { label: 'Configure Profiles', onClick: onOpenProfiles, icon: <Users className="w-3.5 h-3.5" /> },
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <section
      aria-label="Guided vault setup"
      className="mb-5 p-4 sm:p-6 rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] text-[11px] font-semibold mb-2">
            <span>Local-First Vault Setup</span>
            <span className="tabular-nums">· {completedCount}/{steps.length}</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-[var(--pf-ink)] tracking-tight">
            Welcome to your private Personal Finance vault
          </h2>
          <p className="text-xs sm:text-sm text-[var(--pf-ink-sec)] mt-0.5 max-w-2xl">
            No bank accounts are connected yet. Complete any step below to hydrate your real net worth, spending analytics, and cashflow projections — all data stays strictly on your machine.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {steps.map((step, idx) => (
          <div
            key={step.id}
            className={clsx(
              'p-3.5 rounded-[var(--pf-radius-sm)] border flex flex-col justify-between gap-3 transition-colors',
              step.done
                ? 'bg-[var(--pf-pos-bg)]/40 border-[var(--pf-pos)]/30'
                : 'bg-[var(--pf-surface-alt)]/55 border-[var(--pf-border)] hover:border-[var(--pf-border-strong)]'
            )}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={clsx(
                  'w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold mt-0.5',
                  step.done
                    ? 'bg-[var(--pf-pos)] text-[var(--pf-on-pos)]'
                    : 'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)]'
                )}
              >
                {step.done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-semibold text-[var(--pf-ink)] leading-snug">
                  {step.title}
                </h3>
                <p className="text-[11.5px] text-[var(--pf-ink-sec)] mt-0.5 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pl-8">
              <button
                type="button"
                onClick={step.primaryAction.onClick}
                className="pf-pressable px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] inline-flex items-center gap-1.5 cursor-pointer transition-opacity"
              >
                {step.primaryAction.icon}
                <span>{step.primaryAction.label}</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
              {step.secondaryAction && (
                <button
                  type="button"
                  onClick={step.secondaryAction.onClick}
                  className="pf-pressable px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {step.secondaryAction.icon}
                  <span>{step.secondaryAction.label}</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
