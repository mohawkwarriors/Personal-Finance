// External synchronous boot script (CSP script-src 'self' compliant — zero inline JS)
// 1. Prevent flash of wrong theme before React hydrates and keep portal modals in sync
(function () {
  try {
    var saved = localStorage.getItem('personal_finance_color_mode');
    var mode =
      saved === 'light' || saved === 'dark'
        ? saved
        : window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark';
    document.documentElement.classList.add(mode === 'light' ? 'theme-light' : 'theme-dark');
    document.documentElement.setAttribute('data-theme', mode);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#F7F9FC' : '#16181A');
  } catch (e) {
    // Ignore storage access errors in private contexts
  }
})();

// 2. Capture Chrome's beforeinstallprompt synchronously before React mounts so WebAPK install is never missed
(function () {
  window.__pfDeferredInstallPrompt = null;
  window.__pfAppInstalled = false;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__pfDeferredInstallPrompt = e;
    window.dispatchEvent(new CustomEvent('pf:installprompt-ready'));
  });
  window.addEventListener('appinstalled', function () {
    window.__pfDeferredInstallPrompt = null;
    window.__pfAppInstalled = true;
    window.dispatchEvent(new CustomEvent('pf:app-installed'));
  });
})();
