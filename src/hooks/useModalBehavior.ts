import { useEffect, useRef } from 'react';

type CloseHandler = () => void;

interface ModalStackEntry {
  id: number;
  onClose: CloseHandler;
  getElement: () => HTMLElement | null;
}

let nextModalId = 1;
const activeModalStack: ModalStackEntry[] = [];
let savedBodyOverflow: string | null = null;
let globalListenerBound = false;

/** Returns true whenever any modal or drawer managed by useModalBehavior is currently open. */
export function hasOpenModal(): boolean {
  return activeModalStack.length > 0;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isFocusableVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null && el.getClientRects().length === 0) return false;
  if (el.closest('[inert], [aria-hidden="true"]')) return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.visibility === 'collapse' || style.display === 'none') {
      return false;
    }
  }
  return true;
}

function getTopmostDialogElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  for (let i = activeModalStack.length - 1; i >= 0; i--) {
    const el = activeModalStack[i].getElement();
    if (el && document.contains(el)) return el;
  }
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [role="dialog"]')
  );
  return dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
}

function handleGlobalModalKeyDown(e: KeyboardEvent) {
  if (activeModalStack.length === 0) return;

  if (e.key === 'Escape') {
    // Allow inline rename inputs that handle Escape locally to run first if they call preventDefault
    if (e.defaultPrevented) return;
    const topEntry = activeModalStack[activeModalStack.length - 1];
    if (topEntry) {
      e.preventDefault();
      e.stopPropagation();
      topEntry.onClose();
    }
    return;
  }

  if (e.key === 'Tab') {
    const topDialog = getTopmostDialogElement();
    if (!topDialog) return;

    const focusables = Array.from(topDialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      isFocusableVisible
    );
    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (!active || !topDialog.contains(active)) {
      e.preventDefault();
      first.focus();
      return;
    }

    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

function ensureGlobalListener() {
  if (typeof window === 'undefined') return;
  if (!globalListenerBound && activeModalStack.length > 0) {
    window.addEventListener('keydown', handleGlobalModalKeyDown);
    globalListenerBound = true;
  } else if (globalListenerBound && activeModalStack.length === 0) {
    window.removeEventListener('keydown', handleGlobalModalKeyDown);
    globalListenerBound = false;
  }
}

function syncBackgroundModalInert() {
  if (typeof document === 'undefined') return;
  const topIdx = activeModalStack.length - 1;
  activeModalStack.forEach((entry, idx) => {
    const el = entry.getElement();
    if (!el) return;
    const dialogRoot = el.closest('[role="dialog"]') as HTMLElement | null;
    const target = dialogRoot || el;
    if (idx === topIdx) {
      target.removeAttribute('aria-hidden');
      target.removeAttribute('inert');
    } else {
      target.setAttribute('aria-hidden', 'true');
      target.setAttribute('inert', '');
    }
  });
}

/**
 * Shared modal/drawer/sheet ergonomics hook:
 * 1. Closes the topmost open modal on Escape key press.
 * 2. Locks document.body.style.overflow = 'hidden' while any modal is open and restores on close.
 * 3. Moves initial focus to [data-modal-autofocus] (or first focusable), traps Tab / Shift+Tab,
 *    marks stacked background dialogs inert, and restores focus on close.
 */
export function useModalBehavior(isOpen: boolean, onClose: () => void) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const id = nextModalId++;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    if (activeModalStack.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    activeModalStack.push({
      id,
      onClose: () => onCloseRef.current(),
      getElement: () => modalRef.current,
    });
    ensureGlobalListener();
    syncBackgroundModalInert();

    // Move focus into topmost dialog after paint if focus is not already inside it
    const focusTimer = window.setTimeout(() => {
      syncBackgroundModalInert();
      const topDialog = modalRef.current || getTopmostDialogElement();
      if (!topDialog) return;
      const active = document.activeElement as HTMLElement | null;
      if (active && topDialog.contains(active)) return;
      const preferred = topDialog.querySelector<HTMLElement>('[data-modal-autofocus]');
      if (preferred && isFocusableVisible(preferred)) {
        preferred.focus({ preventScroll: true });
        return;
      }
      const focusables = Array.from(topDialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        isFocusableVisible
      );
      // Prefer first non-close interactive element so opening a form modal doesn't land on X
      const nonClose = focusables.find((el) => !/close dialog/i.test(el.getAttribute('aria-label') || ''));
      if (nonClose) {
        nonClose.focus({ preventScroll: true });
      } else if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        topDialog.setAttribute('tabindex', '-1');
        topDialog.focus({ preventScroll: true });
      }
    }, 16);

    return () => {
      window.clearTimeout(focusTimer);
      const idx = activeModalStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        activeModalStack.splice(idx, 1);
      }
      const el = modalRef.current;
      if (el) {
        const dialogRoot = el.closest('[role="dialog"]') as HTMLElement | null;
        (dialogRoot || el).removeAttribute('aria-hidden');
        (dialogRoot || el).removeAttribute('inert');
      }
      ensureGlobalListener();
      syncBackgroundModalInert();

      if (activeModalStack.length === 0 && typeof document !== 'undefined') {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }

      if (previouslyFocused && typeof previouslyFocused.focus === 'function' && document.contains(previouslyFocused)) {
        try {
          previouslyFocused.focus({ preventScroll: true });
        } catch {}
      }
    };
  }, [isOpen]);

  return modalRef;
}
