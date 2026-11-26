import { useEffect, useState } from 'react';

/**
 * Calibrated Expressive & Fluid spring physics (damping ratio ~0.81-0.84):
 * Lively tactile acceleration with a crisp, border-accurate settle and asymmetric fast exits.
 */
export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 28,
  mass: 0.75,
};

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 410,
  damping: 29,
};

export const SPRING_MODAL = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 29,
  mass: 0.85,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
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

export const CHART_ANIMATION_DURATION_MS = 340;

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
