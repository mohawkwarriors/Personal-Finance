import { useEffect, useRef, useState, type RefObject } from 'react';
import { getPrefersReducedMotion } from '../lib/motionConfig';
import { hasOpenModal } from './useModalBehavior';

export type PullToRefreshPhase = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'done' | 'error';

export interface PullRefreshResult {
  ok: boolean;
  message: string;
  offline?: boolean;
}

export interface UsePullToRefreshOptions {
  /** Scoped DOM element (<main>) that receives touch listeners and GPU translate3d feedback. */
  targetRef: RefObject<HTMLElement | null>;
  /** Visual capsule container updated directly via DOM transforms during drag (0 React re-renders). */
  pillRef: RefObject<HTMLDivElement | null>;
  /** SVG progress circle whose strokeDashoffset tracks pull progress 0..1. */
  progressRingRef: RefObject<SVGCircleElement | null>;
  /** Pull arrow/icon wrapper rotated smoothly 0..180deg during drag. */
  pullIconRef: RefObject<HTMLSpanElement | null>;
  /** Whether pull-to-refresh is currently active (mobile only, non-edit, post-bootstrap). */
  enabled: boolean;
  /** Async refresh/sync callback invoked upon releasing past threshold. */
  onRefresh: () => Promise<PullRefreshResult>;
  /** Optional callback fired the moment vertical pull engages (e.g., to cancel horizontal tab swipe state). */
  onPullEngage?: () => void;
}

export interface UsePullToRefreshState {
  phase: PullToRefreshPhase;
  resultMessage: string | null;
  isOfflineResult: boolean;
}

export const PTR_RING_RADIUS = 8;
export const PTR_RING_CIRCUMFERENCE = 2 * Math.PI * PTR_RING_RADIUS;

const DEADZONE_PX = 10;
const THRESHOLD_Y = 60;
const MAX_PULL_Y = 104;
const HOLD_Y = 52;
const MIN_SPINNER_MS = 350;
const DONE_DISPLAY_MS = 1100;
const ERROR_DISPLAY_MS = 1700;
const SNAP_DURATION_MS = 240;

const EXCLUDED_TOUCH_SELECTOR =
  'input, textarea, select, [role="slider"], [role="listbox"], [role="menu"], [contenteditable="true"], .recharts-responsive-container, canvas, [data-no-pull-refresh="true"]';

function isAtPageTop(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const scrollY = window.scrollY;
  const maxScrollTop = Math.max(
    scrollY,
    document.documentElement.scrollTop || 0,
    document.body.scrollTop || 0
  );
  // Guard both scrolled-down state and active iOS negative-scroll upward momentum bounce
  return maxScrollTop <= 1 && scrollY >= -2;
}

function getTouchTargetElement(target: EventTarget | null): HTMLElement | null {
  if (!target) return null;
  if (target instanceof HTMLElement) return target;
  if (target instanceof Element) return target as HTMLElement;
  if (typeof Node !== 'undefined' && target instanceof Node) {
    return target.parentElement;
  }
  return null;
}

function hasScrolledAncestor(target: HTMLElement | null, boundary: HTMLElement | null): boolean {
  let node: HTMLElement | null = target;
  while (node && node !== boundary && node !== document.body && node !== document.documentElement) {
    if (node.scrollTop > 0 && node.scrollHeight > node.clientHeight + 1) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function hasBlockingOverlayOpen(): boolean {
  if (hasOpenModal()) return true;
  if (typeof document === 'undefined') return false;
  if (document.body.style.overflow === 'hidden') return true;
  return Boolean(document.querySelector('[role="dialog"], [role="listbox"]'));
}

function computeDampedPull(rawDeltaY: number): number {
  const effective = Math.max(0, rawDeltaY - DEADZONE_PX);
  if (effective <= 0) return 0;
  // Arms at ~131px raw downward finger travel (damped 60px) while keeping short ~40px drags safely sub-threshold
  return MAX_PULL_Y * (effective / (effective + MAX_PULL_Y * 0.85));
}

function computePillTranslateY(dampedY: number, reducedMotion: boolean): number {
  if (reducedMotion) return 8;
  // Keep top edge strictly >= 4px below sticky header on every visible drag frame
  return 4 + Math.min(dampedY, MAX_PULL_Y) * 0.14;
}

export function usePullToRefresh({
  targetRef,
  pillRef,
  progressRingRef,
  pullIconRef,
  enabled,
  onRefresh,
  onPullEngage,
}: UsePullToRefreshOptions): UsePullToRefreshState {
  const [phase, setPhase] = useState<PullToRefreshPhase>('idle');
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [isOfflineResult, setIsOfflineResult] = useState(false);

  const phaseRef = useRef<PullToRefreshPhase>('idle');
  const refreshRunIdRef = useRef(0);
  const onRefreshRef = useRef(onRefresh);
  const onPullEngageRef = useRef(onPullEngage);
  const isMountedRef = useRef(true);

  onRefreshRef.current = onRefresh;
  onPullEngageRef.current = onPullEngage;

  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  const gestureRef = useRef<{
    tracking: boolean;
    axis: 'undecided' | 'pull' | 'ignore';
    startX: number;
    startY: number;
    dampedY: number;
    hapticFired: boolean;
  }>({
    tracking: false,
    axis: 'undecided',
    startX: 0,
    startY: 0,
    dampedY: 0,
    hapticFired: false,
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const clearTimers = () => {
      if (snapTimerRef.current !== null) {
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      if (statusTimerRef.current !== null) {
        clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const setPhaseSafe = (next: PullToRefreshPhase) => {
      if (phaseRef.current === next) return;
      phaseRef.current = next;
      if (isMountedRef.current) {
        setPhase(next);
      }
    };

    const forceIdleState = () => {
      phaseRef.current = 'idle';
      if (isMountedRef.current) {
        setPhase('idle');
        setResultMessage(null);
        setIsOfflineResult(false);
      }
    };

    const resetDomImmediately = () => {
      const target = targetRef.current;
      if (target) {
        target.style.transition = '';
        target.style.transform = '';
        target.style.willChange = '';
      }
      const pill = pillRef.current;
      if (pill) {
        pill.style.transition = '';
        pill.style.transform = 'translate3d(0, 4px, 0) scale(0.9)';
        pill.style.opacity = '0';
        pill.style.visibility = 'hidden';
      }
      const ring = progressRingRef.current;
      if (ring) {
        ring.style.strokeDashoffset = String(PTR_RING_CIRCUMFERENCE);
      }
      const icon = pullIconRef.current;
      if (icon) {
        icon.style.transform = 'rotate(0deg)';
      }
    };

    const applyDragFrame = (dampedY: number) => {
      const reducedMotion = getPrefersReducedMotion();
      const progress = Math.min(1, dampedY / THRESHOLD_Y);

      const target = targetRef.current;
      if (target) {
        target.style.transition = 'none';
        if (reducedMotion) {
          target.style.transform = '';
          target.style.willChange = '';
        } else {
          target.style.willChange = 'transform';
          target.style.transform = `translate3d(0, ${dampedY.toFixed(1)}px, 0)`;
        }
      }

      const pill = pillRef.current;
      if (pill) {
        const pillY = computePillTranslateY(dampedY, reducedMotion);
        const opacity = Math.min(1, Math.max(0, (dampedY - 4) / 28));
        const scale = reducedMotion ? 1 : progress >= 1 ? 1.03 : 0.9 + progress * 0.1;
        pill.style.visibility = dampedY > 2 ? 'visible' : 'hidden';
        pill.style.transition = 'none';
        pill.style.opacity = opacity.toFixed(3);
        pill.style.transform = `translate3d(0, ${pillY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      }

      const ring = progressRingRef.current;
      if (ring) {
        ring.style.strokeDashoffset = (PTR_RING_CIRCUMFERENCE * (1 - progress)).toFixed(2);
      }

      const icon = pullIconRef.current;
      if (icon) {
        const deg = reducedMotion ? (progress >= 1 ? 180 : 0) : progress * 180;
        icon.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      }
    };

    const snapToIdle = () => {
      clearTimers();
      gestureRef.current.tracking = false;
      gestureRef.current.axis = 'undecided';
      gestureRef.current.dampedY = 0;
      gestureRef.current.hapticFired = false;

      const reducedMotion = getPrefersReducedMotion();
      if (reducedMotion) {
        resetDomImmediately();
        forceIdleState();
        return;
      }

      const target = targetRef.current;
      if (target && target.style.transform) {
        target.style.transition = `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`;
        target.style.transform = 'translate3d(0, 0, 0)';
      }

      const pill = pillRef.current;
      if (pill) {
        pill.style.transition = `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease-out`;
        pill.style.opacity = '0';
        pill.style.transform = 'translate3d(0, 4px, 0) scale(0.9)';
      }

      snapTimerRef.current = setTimeout(() => {
        snapTimerRef.current = null;
        resetDomImmediately();
        forceIdleState();
      }, SNAP_DURATION_MS + 20);
    };

    const holdAtRefreshing = () => {
      const reducedMotion = getPrefersReducedMotion();
      const target = targetRef.current;
      if (target) {
        if (reducedMotion) {
          target.style.transition = '';
          target.style.transform = '';
          target.style.willChange = '';
        } else {
          target.style.transition = `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`;
          target.style.transform = `translate3d(0, ${HOLD_Y}px, 0)`;
        }
      }

      const pill = pillRef.current;
      if (pill) {
        const holdPillY = computePillTranslateY(HOLD_Y, reducedMotion);
        pill.style.visibility = 'visible';
        pill.style.transition = reducedMotion
          ? 'opacity 140ms ease-out'
          : `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1), opacity 140ms ease-out`;
        pill.style.opacity = '1';
        pill.style.transform = `translate3d(0, ${holdPillY.toFixed(1)}px, 0) scale(1)`;
      }
    };

    if (!enabled) {
      refreshRunIdRef.current += 1;
      clearTimers();
      gestureRef.current.tracking = false;
      gestureRef.current.axis = 'undecided';
      gestureRef.current.dampedY = 0;
      gestureRef.current.hapticFired = false;
      resetDomImmediately();
      // Unconditionally sync React state to idle so mid-refresh disables (e.g. Edit Mode) never desync from phaseRef
      forceIdleState();
      return;
    }

    const targetEl = targetRef.current;
    if (!targetEl) return;

    const handleTouchStart = (e: TouchEvent) => {
      // Multi-touch while already tracking (even without subsequent touchmove) must abort pull immediately
      if (e.touches.length > 1) {
        if (gestureRef.current.tracking) {
          if (gestureRef.current.axis === 'pull') {
            snapToIdle();
          } else {
            gestureRef.current.tracking = false;
            gestureRef.current.axis = 'ignore';
          }
        }
        return;
      }

      // Gate 0: only begin a fresh pull when completely idle
      if (phaseRef.current !== 'idle') return;
      // Gate 2: single-finger touch only
      if (e.touches.length !== 1) return;
      // Gate 3: exact top of viewport (no iOS negative bounce)
      if (!isAtPageTop()) return;
      // Gate 4: no modal, drawer, or portaled listbox open
      if (hasBlockingOverlayOpen()) return;

      const touchTarget = getTouchTargetElement(e.target);
      // Gate 5: exclude interactive form controls, sliders, popovers, and Recharts scrubbing surfaces
      if (touchTarget?.closest(EXCLUDED_TOUCH_SELECTOR)) return;
      // Gate 6: do not hijack downward scroll inside a scrolled inner list
      if (hasScrolledAncestor(touchTarget, targetEl)) return;

      clearTimers();
      const touch = e.touches[0];
      gestureRef.current = {
        tracking: true,
        axis: 'undecided',
        startX: touch.clientX,
        startY: touch.clientY,
        dampedY: 0,
        hapticFired: false,
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (!g.tracking) return;

      // Multi-touch (pinch-to-zoom) immediately aborts pull tracking
      if (e.touches.length > 1) {
        if (g.axis === 'pull') {
          snapToIdle();
        } else {
          g.tracking = false;
          g.axis = 'ignore';
        }
        return;
      }

      if (g.axis === 'ignore') return;

      const touch = e.touches[0];
      const deltaX = touch.clientX - g.startX;
      const deltaY = touch.clientY - g.startY;

      if (g.axis === 'undecided') {
        if (Math.abs(deltaX) < DEADZONE_PX && Math.abs(deltaY) < DEADZONE_PX) {
          return;
        }
        if (deltaY >= DEADZONE_PX && deltaY > Math.abs(deltaX) * 1.5 && isAtPageTop()) {
          g.axis = 'pull';
          onPullEngageRef.current?.();
        } else {
          g.axis = 'ignore';
          g.tracking = false;
          return;
        }
      }

      if (g.axis !== 'pull') return;

      if (deltaY <= 0) {
        g.dampedY = 0;
        applyDragFrame(0);
        setPhaseSafe('pulling');
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const dampedY = computeDampedPull(deltaY);
      g.dampedY = dampedY;

      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
      }
      if (typeof requestAnimationFrame === 'function') {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          if (gestureRef.current.axis === 'pull') {
            applyDragFrame(gestureRef.current.dampedY);
          }
        });
      } else {
        applyDragFrame(dampedY);
      }

      if (dampedY >= THRESHOLD_Y) {
        if (!g.hapticFired) {
          g.hapticFired = true;
          try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(10);
            }
          } catch {}
        }
        setPhaseSafe('armed');
      } else {
        setPhaseSafe('pulling');
      }
    };

    const finishGesture = (cancelled: boolean) => {
      const g = gestureRef.current;
      if (!g.tracking) return;

      const wasPulling = g.axis === 'pull';
      const wasArmed = !cancelled && wasPulling && g.dampedY >= THRESHOLD_Y;

      g.tracking = false;
      g.axis = 'undecided';
      g.dampedY = 0;
      g.hapticFired = false;

      if (!wasPulling) return;

      if (!wasArmed) {
        snapToIdle();
        return;
      }

      // Engage refresh flow with monotonic generation token
      clearTimers();
      const runId = ++refreshRunIdRef.current;
      setPhaseSafe('refreshing');
      if (isMountedRef.current) {
        setResultMessage(null);
        setIsOfflineResult(false);
      }
      holdAtRefreshing();

      const startedAt = Date.now();
      void (async () => {
        let outcome: PullRefreshResult = { ok: false, message: 'Refresh failed' };
        try {
          outcome = await onRefreshRef.current();
        } catch {
          outcome = { ok: false, message: 'Refresh failed' };
        }

        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_SPINNER_MS) {
          await new Promise<void>((resolve) => {
            statusTimerRef.current = setTimeout(() => {
              statusTimerRef.current = null;
              resolve();
            }, MIN_SPINNER_MS - elapsed);
          });
        }

        if (!isMountedRef.current || refreshRunIdRef.current !== runId || phaseRef.current !== 'refreshing') {
          return;
        }

        setResultMessage(outcome.message);
        setIsOfflineResult(Boolean(outcome.offline));
        setPhaseSafe(outcome.ok ? 'done' : 'error');

        const displayMs = outcome.ok ? DONE_DISPLAY_MS : ERROR_DISPLAY_MS;
        statusTimerRef.current = setTimeout(() => {
          statusTimerRef.current = null;
          if (isMountedRef.current && refreshRunIdRef.current === runId) {
            snapToIdle();
          }
        }, displayMs);
      })();
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) return;
      finishGesture(false);
    };

    const handleTouchCancel = () => {
      finishGesture(true);
    };

    const handleViewportInterruption = () => {
      if (gestureRef.current.tracking) {
        finishGesture(true);
      }
    };

    targetEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    targetEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    targetEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    targetEl.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    window.addEventListener('resize', handleViewportInterruption, { passive: true });
    window.addEventListener('orientationchange', handleViewportInterruption, { passive: true });

    return () => {
      refreshRunIdRef.current += 1;
      targetEl.removeEventListener('touchstart', handleTouchStart);
      targetEl.removeEventListener('touchmove', handleTouchMove);
      targetEl.removeEventListener('touchend', handleTouchEnd);
      targetEl.removeEventListener('touchcancel', handleTouchCancel);
      window.removeEventListener('resize', handleViewportInterruption);
      window.removeEventListener('orientationchange', handleViewportInterruption);
      clearTimers();
      resetDomImmediately();
      phaseRef.current = 'idle';
    };
  }, [enabled, targetRef, pillRef, progressRingRef, pullIconRef]);

  return {
    phase,
    resultMessage,
    isOfflineResult,
  };
}
