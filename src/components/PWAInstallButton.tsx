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
  const { isInstallable, isInstalled } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className={clsx(
          "pf-pressable transition-all duration-200 cursor-pointer flex items-center justify-center font-medium",
          variant === 'compact'
            ? "min-h-[44px] min-w-[44px] p-2.5 rounded-xl border border-emerald-500/30 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20"
            : "min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-full text-xs border border-emerald-500/30 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 hover:border-emerald-500/50 shadow-sm flex items-center gap-1.5",
          className
        )}
        title="Install as Android App or Web App"
        aria-label="Install as Android App or Web App"
      >
        {variant === 'compact' ? (
          <Smartphone className="w-4 h-4 text-emerald-400" />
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
