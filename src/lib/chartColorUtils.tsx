import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import {
  OWNERSHIP_COLOR_PALETTE,
  type OwnershipColorId,
  type OwnershipColorToken,
} from './accountClassification';

export type GraphColorId = OwnershipColorId;
export type GraphColorToken = OwnershipColorToken;

export const GRAPH_COLOR_PALETTE: readonly GraphColorToken[] = OWNERSHIP_COLOR_PALETTE;
export const CHART_COLORS_STORAGE_KEY = 'finance_chart_colors';
export const CHART_COLOR_SYNC_EVENT = 'chart-color-sync';

const VALID_GRAPH_COLOR_IDS = new Set<string>(GRAPH_COLOR_PALETTE.map((c) => c.id));

export function isValidGraphColorId(val: unknown): val is GraphColorId {
  return typeof val === 'string' && VALID_GRAPH_COLOR_IDS.has(val);
}

export function getGraphColorCssVar(colorId: GraphColorId): string {
  return `var(--pf-chart-${colorId})`;
}

export function getGraphColorLabel(colorId: GraphColorId): string {
  return GRAPH_COLOR_PALETTE.find((c) => c.id === colorId)?.label || 'Sage';
}

export function accentTokenToGraphColorId(token?: string): GraphColorId {
  if (!token) return 'emerald';
  const normalized = token.trim().toLowerCase();
  if (normalized === 'var(--pf-accent)' || normalized === '#5c9ce6' || normalized === '#2563eb' || normalized === 'blue') {
    return 'blue';
  }
  if (normalized === '#9b82c9' || normalized === '#6d4c9e' || normalized === 'purple') {
    return 'purple';
  }
  if (normalized === '#7c85c9' || normalized === '#5b64b0' || normalized === 'indigo') {
    return 'indigo';
  }
  if (normalized === 'var(--pf-ochre)' || normalized === '#d9a760' || normalized === 'ochre' || normalized === 'amber') {
    return 'ochre';
  }
  if (normalized === 'var(--pf-neg)' || normalized === '#e07a70' || normalized === 'coral' || normalized === 'rose') {
    return 'coral';
  }
  if (normalized === '#68b0d8' || normalized === 'cyan') {
    return 'cyan';
  }
  if (normalized === '#4fa8a6' || normalized === 'teal') {
    return 'teal';
  }
  return 'emerald';
}

export function getSavedChartColorsMap(): Record<string, GraphColorId> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(CHART_COLORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, GraphColorId> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (isValidGraphColorId(v)) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function getSavedChartColor(cardId: string): GraphColorId | null {
  const map = getSavedChartColorsMap();
  return map[cardId] ?? null;
}

export function saveChartColor(cardId: string, colorId: GraphColorId | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = getSavedChartColorsMap();
    if (colorId && isValidGraphColorId(colorId)) {
      current[cardId] = colorId;
    } else {
      delete current[cardId];
    }
    window.localStorage.setItem(CHART_COLORS_STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(
      new CustomEvent(CHART_COLOR_SYNC_EVENT, {
        detail: { cardId, colorId },
      })
    );
  } catch {}

  try {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chartColors: { [cardId]: colorId },
      }),
    }).catch(() => {});
  } catch {}
}

export function useChartColor(cardId: string, defaultColorId: GraphColorId) {
  const [savedColorId, setSavedColorId] = useState<GraphColorId | null>(() =>
    getSavedChartColor(cardId)
  );

  useEffect(() => {
    setSavedColorId(getSavedChartColor(cardId));
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<{ cardId?: string; colorId?: GraphColorId | null }>)?.detail;
      if (!detail || !detail.cardId || detail.cardId === cardId) {
        setSavedColorId(getSavedChartColor(cardId));
      }
    };
    window.addEventListener(CHART_COLOR_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CHART_COLOR_SYNC_EVENT, handleSync);
  }, [cardId]);

  const setColor = useCallback(
    (nextColorId: GraphColorId) => {
      setSavedColorId(nextColorId);
      saveChartColor(cardId, nextColorId);
    },
    [cardId]
  );

  const resetColor = useCallback(() => {
    setSavedColorId(null);
    saveChartColor(cardId, null);
  }, [cardId]);

  const effectiveColorId = savedColorId ?? defaultColorId;

  return {
    colorId: effectiveColorId,
    cssColor: getGraphColorCssVar(effectiveColorId),
    isCustomized: savedColorId !== null,
    setColor,
    resetColor,
  };
}

export interface ChartColorPickerProps {
  cardId: string;
  defaultColorId: GraphColorId;
  label?: string;
  compact?: boolean;
  className?: string;
}

export const ChartColorPicker: React.FC<ChartColorPickerProps> = ({
  cardId,
  defaultColorId,
  label,
  compact = false,
  className,
}) => {
  const { colorId, cssColor, isCustomized, setColor, resetColor } = useChartColor(
    cardId,
    defaultColorId
  );
  const [isOpen, setIsOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popW = 236;
    const popH = 174;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popH + 8 || rect.top < popH + 8
        ? Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - popH - 8))
        : Math.max(8, rect.top - popH - 6);
    setPopoverPos({ top, left });
  }, []);

  const handleToggle = useCallback(() => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    updatePosition();
    setIsOpen(true);
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleDismiss = () => setIsOpen(false);
    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (popoverRef.current && target && popoverRef.current.contains(target)) return;
      setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('resize', handleDismiss);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('resize', handleDismiss);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        data-chart-color-trigger={cardId}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`Change ${label || 'graph'} color`}
        title={`Graph color: ${getGraphColorLabel(colorId)}. Click to customize.`}
        className={clsx(
          'pf-pressable h-6 px-2 text-[11px] font-medium rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0',
          className
        )}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
          style={{ backgroundColor: cssColor }}
          aria-hidden="true"
        />
        <span className={clsx(compact ? 'hidden @card-wide:inline' : 'inline')}>Color</span>
        <ChevronDown
          className={clsx(
            'w-3 h-3 text-[var(--pf-ink-muted)] shrink-0 transition-transform duration-150',
            isOpen && 'rotate-180'
          )}
        />
      </button>

      {isOpen &&
        popoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-chart-color-popover={cardId}
            role="dialog"
            aria-label={`${label || 'Graph'} color picker`}
            style={{ top: popoverPos.top, left: popoverPos.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[120] w-[236px] rounded-[var(--pf-radius-menu)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl p-3 space-y-2.5 text-[var(--pf-ink)]"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cssColor }}
                />
                <span>Graph Color</span>
              </span>
              {isCustomized && (
                <button
                  type="button"
                  onClick={() => {
                    resetColor();
                    setIsOpen(false);
                  }}
                  className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer transition-colors"
                  title="Reset graph color to default"
                >
                  Reset
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-4 gap-1.5"
              role="radiogroup"
              aria-label={`Select color for ${label || 'graph'}`}
            >
              {GRAPH_COLOR_PALETTE.map((token) => {
                const isChosen = colorId === token.id;
                const swatchColor = getGraphColorCssVar(token.id);
                return (
                  <button
                    key={token.id}
                    type="button"
                    role="radio"
                    aria-checked={isChosen}
                    aria-label={`${label || 'Graph'} color: ${token.label}`}
                    title={token.label}
                    onClick={() => {
                      setColor(token.id);
                      setIsOpen(false);
                    }}
                    className="flex flex-col items-center gap-1 py-1.5 px-1 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer"
                  >
                    <span
                      style={{ backgroundColor: swatchColor }}
                      className={clsx(
                        'w-6 h-6 rounded-full flex items-center justify-center transition-transform',
                        isChosen && 'ring-2 ring-[var(--pf-ink)] ring-offset-2 ring-offset-[var(--pf-surface)] scale-105'
                      )}
                    >
                      {isChosen && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: 'var(--pf-chart-on-swatch)' }}
                        />
                      )}
                    </span>
                    <span className="text-[10px] text-[var(--pf-ink-muted)] leading-snug whitespace-nowrap">
                      {token.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
