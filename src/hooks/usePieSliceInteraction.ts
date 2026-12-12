import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export interface PieSliceInteraction {
  activeId: string | null;
  hoveredId: string | null;
  pinnedId: string | null;
  markTouch: () => void;
  handleEnter: (id: string | null) => void;
  handleLeave: () => void;
  handleClick: (id: string | null) => void;
  clearSelection: () => void;
}

const TOUCH_SYNTH_WINDOW_MS = 700;

/**
 * Unified Desktop Hover + Touch/Click Pie Slice Highlight Hook (`CARD_DESIGN_RULES.motion.pieClickMatchesDesktopHover`).
 *
 * - Ignores synthesized `mouseenter` / `mouseleave` events immediately after `touchstart` so
 *   tapping a slice on mobile never self-cancels in the same tap gesture.
 * - Toggles pinned selection on click/tap (matching desktop hover bloom & center readout) and
 *   dismisses cleanly when tapping or clicking outside the card container.
 * - Blurs any accidentally focused Recharts SVG node so browsers never draw a focus box.
 */
export function usePieSliceInteraction(
  containerRef: React.RefObject<HTMLElement | null>
): PieSliceInteraction {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const pinnedIdRef = useRef<string | null>(null);
  const lastTouchTimeRef = useRef<number>(0);

  const markTouch = useCallback(() => {
    lastTouchTimeRef.current = Date.now();
  }, []);

  const handleEnter = useCallback((id: string | null) => {
    if (Date.now() - lastTouchTimeRef.current < TOUCH_SYNTH_WINDOW_MS) {
      return;
    }
    setHoveredId(id);
  }, []);

  const handleLeave = useCallback(() => {
    if (Date.now() - lastTouchTimeRef.current < TOUCH_SYNTH_WINDOW_MS) {
      return;
    }
    setHoveredId(null);
  }, []);

  const clearSelection = useCallback(() => {
    pinnedIdRef.current = null;
    setPinnedId(null);
    setHoveredId(null);
  }, []);

  const handleClick = useCallback((id: string | null) => {
    if (typeof document !== 'undefined') {
      const activeEl = document.activeElement as (SVGElement & { blur?: () => void }) | null;
      if (activeEl && activeEl instanceof SVGElement) {
        activeEl.blur?.();
      }
    }

    if (!id) {
      pinnedIdRef.current = null;
      setPinnedId(null);
      setHoveredId(null);
      return;
    }

    if (pinnedIdRef.current === id) {
      pinnedIdRef.current = null;
      setPinnedId(null);
      setHoveredId(null);
    } else {
      pinnedIdRef.current = id;
      setPinnedId(id);
    }
  }, []);

  useEffect(() => {
    if (pinnedId === null || typeof document === 'undefined') return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      if (!container.contains(event.target as Node)) {
        pinnedIdRef.current = null;
        setPinnedId(null);
        setHoveredId(null);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [pinnedId, containerRef]);

  return {
    activeId: hoveredId ?? pinnedId,
    hoveredId,
    pinnedId,
    markTouch,
    handleEnter,
    handleLeave,
    handleClick,
    clearSelection,
  };
}
