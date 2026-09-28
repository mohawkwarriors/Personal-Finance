import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X, Share } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already running as standalone or not installable, don't show anything
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#10B981] hover:text-white bg-[#10B981]/10 hover:bg-[#10B981] border border-[#10B981]/20 hover:border-[#10B981] transition-all cursor-pointer shadow-lg shadow-emerald-950/20"
        title="Install as a standalone App"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  // iOS Safari flow (WebKit doesn't trigger beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#10B981] hover:text-white bg-[#10B981]/10 hover:bg-[#10B981] border border-[#10B981]/20 hover:border-[#10B981] transition-all cursor-pointer shadow-lg shadow-emerald-950/20"
          title="Install as an iOS App"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#18181B] border border-[#27272A] p-6 shadow-2xl relative">
              <button
                onClick={() => setShowIOSGuide(false)}
                className="absolute top-4 right-4 p-1 text-zinc-400 hover:text-zinc-200 transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#10B981]/10 flex items-center justify-center mb-4">
                  <Download className="w-6 h-6 text-[#10B981]" />
                </div>
                <h3 className="text-base font-semibold text-[#F4F4F5]">Install Finance Dashboard</h3>
                <p className="mt-2 text-xs text-zinc-400 leading-relaxed">
                  Install this dashboard on your iPhone or iPad for a full-screen, native application experience.
                </p>
              </div>

              <div className="mt-5 space-y-4 border-t border-[#27272A] pt-5 text-xs text-zinc-300">
                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-400 font-semibold font-mono text-[10px]">
                    1
                  </div>
                  <div className="leading-relaxed">
                    Tap the <strong className="text-white">Share</strong> button in Safari's bottom toolbar (looks like <Share className="w-3.5 h-3.5 inline mx-0.5" />).
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-400 font-semibold font-mono text-[10px]">
                    2
                  </div>
                  <div className="leading-relaxed">
                    Scroll down the options list and tap <strong className="text-white">Add to Home Screen</strong>.
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full py-2 rounded-xl bg-zinc-850 hover:bg-zinc-800 text-xs font-semibold text-[#F4F4F5] border border-[#27272A] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
