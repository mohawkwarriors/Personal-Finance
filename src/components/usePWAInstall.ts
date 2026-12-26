import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __pfDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __pfAppInstalled?: boolean;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? (window.__pfDeferredInstallPrompt ?? null) : null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      Boolean(window.__pfAppInstalled) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS, setIsIOS] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.navigator
      ? /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase())
      : false
  );
  const [isAndroid, setIsAndroid] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.navigator
      ? /android/.test(window.navigator.userAgent.toLowerCase())
      : false
  );
  const [isSecureContext, setIsSecureContext] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(window.isSecureContext) : true
  );
  const [hasServiceWorker, setHasServiceWorker] = useState(false);
  const [manifestLoaded, setManifestLoaded] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkStandalone = () =>
      Boolean(window.__pfAppInstalled) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());
    setIsSecureContext(Boolean(window.isSecureContext));

    // Consume any prompt captured synchronously in index.html before React hydrated
    if (window.__pfDeferredInstallPrompt) {
      setDeferredPrompt(window.__pfDeferredInstallPrompt);
    }

    if (window.navigator) {
      const ua = window.navigator.userAgent.toLowerCase();
      setIsIOS(/iphone|ipad|ipod/.test(ua));
      setIsAndroid(/android/.test(ua));
    }

    // Live Service Worker readiness check
    let swUpdateListener: (() => void) | null = null;
    if ('serviceWorker' in navigator) {
      const updateSw = () => {
        if (navigator.serviceWorker.controller) {
          setHasServiceWorker(true);
        } else {
          navigator.serviceWorker.getRegistration().then((reg) => {
            setHasServiceWorker(Boolean(reg && (reg.active || reg.waiting || reg.installing)));
          }).catch(() => {});
        }
      };
      swUpdateListener = updateSw;
      updateSw();
      navigator.serviceWorker.ready.then(() => setHasServiceWorker(true)).catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', updateSw);
    }

    // Live Manifest link check
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    setManifestLoaded(Boolean(manifestLink && manifestLink.href));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__pfDeferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handlePromptReady = () => {
      if (window.__pfDeferredInstallPrompt) {
        setDeferredPrompt(window.__pfDeferredInstallPrompt);
      }
    };

    const handleAppInstalled = () => {
      window.__pfDeferredInstallPrompt = null;
      window.__pfAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const standaloneMq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) setIsInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pf:installprompt-ready', handlePromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pf:app-installed', handleAppInstalled);
    standaloneMq.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      if (swUpdateListener && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', swUpdateListener);
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pf:installprompt-ready', handlePromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pf:app-installed', handleAppInstalled);
      standaloneMq.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPrompt || (typeof window !== 'undefined' ? window.__pfDeferredInstallPrompt : null);
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      window.__pfDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        window.__pfAppInstalled = true;
        setIsInstalled(true);
        return true;
      }
    } catch (err) {
      console.warn('Install prompt failed:', err);
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isSecureContext,
    hasServiceWorker,
    manifestLoaded,
    install,
    deferredPrompt,
  };
}
