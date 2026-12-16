import React, { useRef, type RefObject } from 'react';
import { ArrowDown, RefreshCw, CheckCircle2, AlertTriangle, WifiOff } from 'lucide-react';
import clsx from 'clsx';
import {
  usePullToRefresh,
  PTR_RING_RADIUS,
  PTR_RING_CIRCUMFERENCE,
  type PullRefreshResult,
} from '../hooks/usePullToRefresh';
import { usePrefersReducedMotion } from '../lib/motionConfig';

interface MobilePullToRefreshProps {
  /** Scoped <main> element that receives touch listeners and GPU pull displacement. */
  targetRef: RefObject<HTMLElement | null>;
  /** Disabled while bootstrapping or in Edit Mode. */
  enabled: boolean;
  /** True when SimpleFIN Bridge is connected so copy accurately reflects live bank sync vs local refresh. */
  isSimpleFinConnected: boolean;
  /** Async sync/refresh handler awaited while the indicator holds in refreshing state. */
  onRefresh: () => Promise<PullRefreshResult>;
  /** Fired when vertical pull locks in, allowing App.tsx to clear horizontal tab-swipe tracking. */
  onPullEngage?: () => void;
}

/**
 * Isolated mobile-only (< 768px) pull-to-refresh controller & Nordic full-capsule indicator.
 * Calling `usePullToRefresh` inside this leaf component guarantees 0 re-renders of `App.tsx`
 * during touch dragging and phase transitions, and zero desktop DOM/listener footprint.
 */
export const MobilePullToRefresh: React.FC<MobilePullToRefreshProps> = React.memo(
  function MobilePullToRefresh({
    targetRef,
    enabled,
    isSimpleFinConnected,
    onRefresh,
    onPullEngage,
  }) {
    const pillRef = useRef<HTMLDivElement | null>(null);
    const progressRingRef = useRef<SVGCircleElement | null>(null);
    const pullIconRef = useRef<HTMLSpanElement | null>(null);
    const prefersReducedMotion = usePrefersReducedMotion();

    const { phase, resultMessage, isOfflineResult } = usePullToRefresh({
      targetRef,
      pillRef,
      progressRingRef,
      pullIconRef,
      enabled,
      onRefresh,
      onPullEngage,
    });

    const isPullOrArmed = phase === 'idle' || phase === 'pulling' || phase === 'armed';

    const label = (() => {
      switch (phase) {
        case 'armed':
          return isSimpleFinConnected ? 'Release to sync' : 'Release to refresh';
        case 'refreshing':
          return isSimpleFinConnected ? 'Syncing data…' : 'Refreshing data…';
        case 'done':
          return resultMessage || (isSimpleFinConnected ? 'Synced' : 'Data refreshed');
        case 'error':
          return resultMessage || (isOfflineResult ? 'Offline' : 'Sync failed');
        case 'pulling':
        case 'idle':
        default:
          return isSimpleFinConnected ? 'Pull to sync' : 'Pull to refresh';
      }
    })();

    // Announce only meaningful refresh lifecycle transitions to screen readers
    const liveAnnouncement =
      phase === 'refreshing' || phase === 'done' || phase === 'error' ? label : '';

    const pillToneClass = (() => {
      if (phase === 'done') {
        return 'bg-[var(--pf-surface)]/95 border-[var(--pf-pos)]/40 text-[var(--pf-pos-ink)]';
      }
      if (phase === 'error') {
        return isOfflineResult
          ? 'bg-[var(--pf-surface)]/95 border-[var(--pf-ochre)]/40 text-[var(--pf-ochre-ink)]'
          : 'bg-[var(--pf-surface)]/95 border-[var(--pf-neg)]/40 text-[var(--pf-neg-ink)]';
      }
      if (phase === 'armed') {
        return 'bg-[var(--pf-surface)]/95 border-[var(--pf-accent)]/45 text-[var(--pf-ink)]';
      }
      return 'bg-[var(--pf-surface)]/95 border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)]';
    })();

    return (
      <>
        {/* Permanently mounted live region so iOS VoiceOver & Android TalkBack never drop announcements */}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {liveAnnouncement}
        </div>

        {/* Zero-height z-30 overlay slot: paints above translated <main> (z-auto) and below sticky header (z-40) */}
        <div
          data-ptr-slot="true"
          className="relative h-0 overflow-visible z-30 md:hidden pointer-events-none"
        >
          {/* In reduced-motion mode (<main> stays stationary), dock right beside the left-aligned tab <h1> to prevent overlap */}
          <div
            className={clsx(
              'absolute inset-x-0 top-0 flex pointer-events-none',
              prefersReducedMotion ? 'justify-end pr-3' : 'justify-center'
            )}
          >
            <div
              ref={pillRef}
              aria-hidden="true"
              data-ptr-pill="true"
              data-ptr-phase={phase}
              style={{
                opacity: 0,
                visibility: 'hidden',
                transform: 'translate3d(0, 4px, 0) scale(0.9)',
              }}
              className={clsx(
                'h-fit inline-flex items-center gap-2 py-1.5 px-3.5 rounded-full border shadow-lg backdrop-blur-xl text-xs font-medium leading-none whitespace-nowrap will-change-transform select-none transition-colors duration-150',
                pillToneClass
              )}
            >
              {isPullOrArmed && (
                <span className="relative inline-flex items-center justify-center w-[18px] h-[18px] shrink-0">
                  <svg
                    viewBox="0 0 20 20"
                    className="w-[18px] h-[18px] -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="10"
                      cy="10"
                      r={PTR_RING_RADIUS}
                      fill="none"
                      stroke="var(--pf-border-strong)"
                      strokeWidth="2"
                    />
                    <circle
                      ref={progressRingRef}
                      cx="10"
                      cy="10"
                      r={PTR_RING_RADIUS}
                      fill="none"
                      stroke={phase === 'armed' ? 'var(--pf-pos)' : 'var(--pf-accent)'}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={PTR_RING_CIRCUMFERENCE}
                      strokeDashoffset={PTR_RING_CIRCUMFERENCE}
                    />
                  </svg>
                  <span
                    ref={pullIconRef}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <ArrowDown
                      className={clsx(
                        'w-2.5 h-2.5 transition-colors duration-150',
                        phase === 'armed' ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink-sec)]'
                      )}
                    />
                  </span>
                </span>
              )}

              {phase === 'refreshing' && (
                <RefreshCw className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] animate-spin shrink-0" />
              )}

              {phase === 'done' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--pf-pos-ink)] shrink-0" />
              )}

              {phase === 'error' &&
                (isOfflineResult ? (
                  <WifiOff className="w-3.5 h-3.5 text-[var(--pf-ochre-ink)] shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--pf-neg-ink)] shrink-0" />
                ))}

              <span className="max-w-[220px] truncate">{label}</span>
            </div>
          </div>
        </div>
      </>
    );
  }
);
