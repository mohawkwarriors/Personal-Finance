import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X, Share, MoreVertical, Smartphone, CheckCircle2 } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);
  const [showGenericGuide, setShowGenericGuide] = useState(false);

  // If already running as standalone on home screen, hide install button
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (!outcome) {
        // If user dismissed or prompt failed, open appropriate guide
        if (isAndroid) setShowAndroidGuide(true);
        else if (isIOS) setShowIOSGuide(true);
      }
      return;
    }

    if (isIOS) {
      setShowIOSGuide(true);
    } else if (isAndroid) {
      setShowAndroidGuide(true);
    } else {
      setShowGenericGuide(true);
    }
  };

  return (
    <>
      <button
        onClick={handleInstallClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#10B981] hover:text-white bg-[#10B981]/10 hover:bg-[#10B981] border border-[#10B981]/20 hover:border-[#10B981] transition-all cursor-pointer shadow-lg shadow-emerald-950/20"
        title="Install as an App on Android or iPhone"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>

      {/* iOS Safari Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-[#18181B] border border-[#27272A] p-6 shadow-2xl relative">
            <button
              onClick={() => setShowIOSGuide(false)}
              className="absolute top-4 right-4 p-1 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-3 text-emerald-400">
                <Smartphone className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#F4F4F5]">Install on iPhone / iPad</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Add to your home screen for full-screen standalone app view with instant launch.
              </p>
            </div>

            <div className="mt-5 space-y-3.5 border-t border-[#27272A] pt-5 text-xs text-zinc-300">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-emerald-400 font-bold font-mono text-[11px]">
                  1
                </div>
                <div className="leading-relaxed">
                  In Safari, tap the <strong className="text-white">Share</strong> button in the bottom menu bar (<Share className="w-3.5 h-3.5 inline mx-0.5 text-emerald-400" />).
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-emerald-400 font-bold font-mono text-[11px]">
                  2
                </div>
                <div className="leading-relaxed">
                  Scroll down the share sheet and tap <strong className="text-white">Add to Home Screen</strong>.
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-emerald-400 font-bold font-mono text-[11px]">
                  3
                </div>
                <div className="leading-relaxed">
                  Tap <strong className="text-white">Add</strong> in the top-right corner to finish.
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-black transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Android Chrome Guide Modal */}
      {showAndroidGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-[#18181B] border border-[#27272A] p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAndroidGuide(false)}
              className="absolute top-4 right-4 p-1 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-3 text-emerald-400">
                <Smartphone className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#F4F4F5]">Install on Android</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Install as a native application in your Android app drawer and home screen.
              </p>
            </div>

            <div className="mt-5 space-y-3.5 border-t border-[#27272A] pt-5 text-xs text-zinc-300">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-emerald-400 font-bold font-mono text-[11px]">
                  1
                </div>
                <div className="leading-relaxed">
                  In Chrome, tap the <strong className="text-white">three dots menu (⋮)</strong> in the top-right corner (<MoreVertical className="w-3.5 h-3.5 inline text-emerald-400" />).
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-emerald-400 font-bold font-mono text-[11px]">
                  2
                </div>
                <div className="leading-relaxed">
                  Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 text-emerald-400 font-bold font-mono text-[11px]">
                  3
                </div>
                <div className="leading-relaxed">
                  Confirm <strong className="text-white">Install</strong>. The app icon will appear with your other apps!
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowAndroidGuide(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-black transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Desktop / Generic Guide Modal */}
      {showGenericGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-[#18181B] border border-[#27272A] p-6 shadow-2xl relative">
            <button
              onClick={() => setShowGenericGuide(false)}
              className="absolute top-4 right-4 p-1 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-3 text-emerald-400">
                <Download className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#F4F4F5]">Install App</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Install Personal Finance on your device for standalone window performance.
              </p>
            </div>

            <div className="mt-5 space-y-3 border-t border-[#27272A] pt-5 text-xs text-zinc-300">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>On Desktop Chrome/Edge: Click the install icon in the address bar or menu.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>On iPhone: Tap Share (<Share className="w-3 h-3 inline" />) &gt; Add to Home Screen.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>On Android: Tap Menu (<MoreVertical className="w-3 h-3 inline" />) &gt; Install app.</span>
              </div>
            </div>

            <button
              onClick={() => setShowGenericGuide(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
