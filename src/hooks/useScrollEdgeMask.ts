import { useCallback, useEffect } from 'react';

const EDGE_THRESHOLD_PX = 4;
const DEFAULT_FADE_PX = 20;

/**
 * Dynamically updates `--pf-mask-top` and `--pf-mask-bottom` CSS custom properties
 * on a scrollable list element (`.pf-scroll-fade-y`) using passive scroll, ResizeObserver,
 * and rAF-debounced MutationObserver listeners — zero React re-renders during scroll,
 * accurately refreshes when inner children expand/collapse (e.g. inline tagging rails or
 * row editors) or inside AnimatePresence portals, and works identically in Dark & Light modes.
 */
export function useScrollEdgeMask(
  ref: React.RefObject<HTMLElement | null>,
  deps: readonly unknown[] = [],
  fadePx: number = DEFAULT_FADE_PX
): void {
  const syncMask = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= EDGE_THRESHOLD_PX) {
      el.style.setProperty('--pf-mask-top', '0px');
      el.style.setProperty('--pf-mask-bottom', '0px');
      return;
    }
    const topFade = el.scrollTop > EDGE_THRESHOLD_PX ? `${fadePx}px` : '0px';
    const botFade = maxScroll - el.scrollTop > EDGE_THRESHOLD_PX ? `${fadePx}px` : '0px';
    el.style.setProperty('--pf-mask-top', topFade);
    el.style.setProperty('--pf-mask-bottom', botFade);
  }, [ref, fadePx]);

  useEffect(() => {
    let rafId: number | null = null;
    let mountRafId: number | null = null;
    let disposed = false;
    let attachedEl: HTMLElement | null = null;
    let ro: ResizeObserver | null = null;
    let mo: MutationObserver | null = null;

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncMask();
      });
    };

    const bindToElement = (el: HTMLElement) => {
      attachedEl = el;
      syncMask();
      scheduleSync();
      el.addEventListener('scroll', syncMask, { passive: true });

      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(scheduleSync);
        ro.observe(el);
      }

      if (typeof MutationObserver !== 'undefined') {
        mo = new MutationObserver(scheduleSync);
        mo.observe(el, { childList: true, subtree: true });
      }
    };

    let attempts = 0;
    const tryAttach = () => {
      if (disposed) return;
      const el = ref.current;
      if (el) {
        bindToElement(el);
      } else if (attempts < 12) {
        attempts += 1;
        mountRafId = window.requestAnimationFrame(tryAttach);
      }
    };

    tryAttach();

    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (mountRafId !== null) window.cancelAnimationFrame(mountRafId);
      if (attachedEl) attachedEl.removeEventListener('scroll', syncMask);
      ro?.disconnect();
      mo?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncMask, ...deps]);
}
