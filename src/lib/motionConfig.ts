import React, { useEffect, useState } from 'react';

/**
 * Calibrated Expressive & Fluid spring physics (matched to approved Expressive preset):
 * Lively tactile overshoot (stiffness ~340, damping ~23) with crisp asymmetric fast exits.
 */
export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 340,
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
  stiffness: 340,
  damping: 23,
  mass: 0.82,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 26,
};

export const EASE_EXPRESSIVE = [0.16, 1, 0.3, 1] as const;

export const EXIT_FAST = {
  duration: 0.14,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const BACKDROP_ENTER = {
  duration: 0.16,
  ease: [0.16, 1, 0.3, 1] as const,
};

export const CHART_ANIMATION_DURATION_MS = 420;

/**
 * Increments whenever a Keep-Alive tab panel becomes active, enabling hero odometers
 * to replay a crisp GPU settle-in roll on tab entry without remounting the panel.
 */
export const TabActivationContext = React.createContext<number>(0);

// Shared module-level subscription so multiple cards never attach duplicate MediaQueryList listeners
type Listener = (reduced: boolean) => void;
const reducedMotionListeners = new Set<Listener>();
let mediaQueryList: MediaQueryList | null = null;
let cachedReducedMotion = false;
let initializedMediaQuery = false;

function initReducedMotionQuery() {
  if (initializedMediaQuery || typeof window === 'undefined' || !window.matchMedia) return;
  initializedMediaQuery = true;
  mediaQueryList = window.matchMedia('(prefers-reduced-motion: reduce)');
  cachedReducedMotion = mediaQueryList.matches;
  const onChange = (e: MediaQueryListEvent) => {
    cachedReducedMotion = e.matches;
    reducedMotionListeners.forEach((fn) => fn(cachedReducedMotion));
  };
  mediaQueryList.addEventListener('change', onChange);
}

export function getPrefersReducedMotion(): boolean {
  initReducedMotionQuery();
  return cachedReducedMotion;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => getPrefersReducedMotion());

  useEffect(() => {
    initReducedMotionQuery();
    setReduced(cachedReducedMotion);
    reducedMotionListeners.add(setReduced);
    return () => {
      reducedMotionListeners.delete(setReduced);
    };
  }, []);

  return reduced;
}
