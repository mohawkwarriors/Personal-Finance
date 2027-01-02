import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Calibrated Expressive & Fluid spring physics (matched to approved Expressive preset):
 * Lively tactile overshoot (stiffness ~340, damping ~23) with crisp asymmetric fast exits.
 */
export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 575,
  damping: 23,
  mass: 0.78,
};

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 24,
};

export const SPRING_MODAL = {
  type: 'spring' as const,
  stiffness: 575,
  damping: 23,
  mass: 0.82,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 575,
  damping: 34,
};

export const SPRING_POPOVER = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 28,
  mass: 0.8,
};

export const EASE_EXPRESSIVE = [0.16, 1, 0.3, 1] as const;

export const MOTION_DURATIONS_MS = {
  micro: 140,
  reveal: 200,
  settle: 240,
  exit: 100,
} as const;

export const COLLAPSE_ENTER = {
  duration: MOTION_DURATIONS_MS.reveal / 1000,
  ease: EASE_EXPRESSIVE,
};

export const EXIT_FAST = {
  duration: 0.1,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const BACKDROP_ENTER = {
  duration: 0.11,
  ease: [0.16, 1, 0.3, 1] as const,
};

export interface TabActivationState {
  wave: number;
  isActive: boolean;
}

/**
 * Tracks each Keep-Alive tab panel's active state and monotonically incrementing activation wave,
 * enabling viewport-aware card/chart/odometer reveals without remounting the panel.
 */
export const TabActivationContext = React.createContext<TabActivationState>({
  wave: 0,
  isActive: true,
});

export interface CardRevealState {
  wave: number;
  delayMs: number;
}

/**
 * Provided by each card slot once the card is visible (immediately above the fold or upon
 * intersecting the viewport when scrolled into view), synchronizing odometer rolls with card/chart reveals.
 * Defaults to wave=1 so standalone drawers/modals (e.g., AccountDetailDrawer) also roll crisply on mount.
 */
export const CardRevealContext = React.createContext<CardRevealState>({
  wave: 1,
  delayMs: 40,
});

// App-level motion preference ('full' by default so OS desktop settings like Windows
// "Animation effects: Off" do not suppress dashboard graph/odometer animations;
// users can still opt into reduced motion via setMotionPreference('reduced')).
export type MotionPreference = 'full' | 'reduced';
const MOTION_PREF_STORAGE_KEY = 'pf_motion_preference';

type Listener = (reduced: boolean) => void;
const reducedMotionListeners = new Set<Listener>();
let cachedMotionPreference: MotionPreference = 'full';
let initializedMotionPreference = false;

function syncDocumentMotionAttr(pref: MotionPreference) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-motion', pref);
}

function initMotionPreference() {
  if (initializedMotionPreference || typeof window === 'undefined') return;
  initializedMotionPreference = true;
  let osPrefersReduced = false;
  try {
    osPrefersReduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {}
  try {
    const saved = window.localStorage?.getItem(MOTION_PREF_STORAGE_KEY);
    if (saved === 'reduced' || saved === 'full') {
      cachedMotionPreference = saved;
    } else {
      cachedMotionPreference = osPrefersReduced ? 'reduced' : 'full';
    }
  } catch {
    cachedMotionPreference = osPrefersReduced ? 'reduced' : 'full';
  }
  syncDocumentMotionAttr(cachedMotionPreference);
  try {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', (ev) => {
        try {
          if (window.localStorage?.getItem(MOTION_PREF_STORAGE_KEY)) return;
        } catch {}
        cachedMotionPreference = ev.matches ? 'reduced' : 'full';
        syncDocumentMotionAttr(cachedMotionPreference);
        reducedMotionListeners.forEach((fn) => fn(ev.matches));
      });
    }
  } catch {}
}

export function getMotionPreference(): MotionPreference {
  initMotionPreference();
  return cachedMotionPreference;
}

export function setMotionPreference(pref: MotionPreference): void {
  initMotionPreference();
  cachedMotionPreference = pref;
  try {
    window.localStorage?.setItem(MOTION_PREF_STORAGE_KEY, pref);
  } catch {}
  syncDocumentMotionAttr(pref);
  const isReduced = pref === 'reduced';
  reducedMotionListeners.forEach((fn) => fn(isReduced));
}

export function getPrefersReducedMotion(): boolean {
  initMotionPreference();
  return cachedMotionPreference === 'reduced';
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => getPrefersReducedMotion());

  useEffect(() => {
    initMotionPreference();
    const isReduced = cachedMotionPreference === 'reduced';
    setReduced(isReduced);
    reducedMotionListeners.add(setReduced);
    return () => {
      reducedMotionListeners.delete(setReduced);
    };
  }, []);

  return reduced;
}

/**
 * Triggers an alternating CSS GPU chart-wipe wave ('a' | 'b') whenever interactive chart
 * controls (timeframe, account filter, horizon, granularity, view mode) change AFTER initial mount.
 * Auto-clears after settling so window resizes never cause stray replays.
 */
export function useChartReplayWave(triggerKey: string | number): 'a' | 'b' | undefined {
  const prefersReducedMotion = usePrefersReducedMotion();
  const prevKeyRef = useRef<string | number>(triggerKey);
  const [wave, setWave] = useState<number>(0);

  useLayoutEffect(() => {
    if (prevKeyRef.current === triggerKey) return;
    prevKeyRef.current = triggerKey;
    if (prefersReducedMotion) {
      setWave(0);
      return;
    }
    setWave((w) => w + 1);
  }, [triggerKey, prefersReducedMotion]);

  useEffect(() => {
    if (wave <= 0) return;
    const timer = window.setTimeout(() => {
      setWave((cur) => (cur === wave ? 0 : cur));
    }, 860);
    return () => window.clearTimeout(timer);
  }, [wave]);

  if (prefersReducedMotion || wave <= 0) return undefined;
  return wave % 2 === 1 ? 'a' : 'b';
}
