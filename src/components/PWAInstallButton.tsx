import React, { useState, Suspense } from 'react';
import { Smartphone, Download } from 'lucide-react';
import clsx from 'clsx';
import { usePWAInstall } from './usePWAInstall';

const LazyPWAInstallModal = React.lazy(() =>
  import('./PWAInstallModal').then((m) => ({ default: m.PWAInstallModal }))
);

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ className, variant = 'full' }) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    // When Chrome has a native WebAPK install prompt ready, trigger it directly in 1 tap
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setIsModalOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={clsx(
          "pf-pressable transition-all duration-200 cursor-pointer flex items-center justify-center font-medium relative",
          variant === 'compact'
            ? isInstallable
              ? "min-h-[44px] min-w-[44px] p-2 rounded-[6px] border border-[var(--pf-pos)]/40 text-[var(--pf-pos-ink)] bg-[var(--pf-pos-bg)]"
              : "min-h-[44px] min-w-[44px] p-2 rounded-[6px] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] bg-[var(--pf-surface)]"
            : "min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-full text-xs border border-emerald-500/30 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 hover:border-emerald-500/50 shadow-sm flex items-center gap-1.5",
          className
        )}
        title={isInstallable ? "Install Chrome Web App (WebAPK)" : "Install as Android Web App"}
        aria-label={isInstallable ? "Install Chrome Web App" : "Install as Android Web App"}
      >
        {variant === 'compact' ? (
          <>
            {isInstallable ? (
              <Download className="w-4 h-4" />
            ) : (
              <Smartphone className="w-4 h-4" />
            )}
            {isInstallable && (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[var(--pf-pos)] animate-pulse" />
            )}
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Install App</span>
            {isInstallable && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </>
        )}
      </button>

      {isModalOpen && (
        <Suspense fallback={null}>
          <LazyPWAInstallModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
};
