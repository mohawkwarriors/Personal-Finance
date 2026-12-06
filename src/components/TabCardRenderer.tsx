import React, { Suspense, useState, useEffect, useLayoutEffect, useContext, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';
import {
  GripVertical, EyeOff, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw,
  LayoutGrid, Eye, Plus, Settings, Pencil, Layers, ChevronsLeft, ChevronsRight, Move, ChevronDown
} from 'lucide-react';
import clsx from 'clsx';
import { ContainerIcon, CONTAINER_ICON_OPTIONS } from './ContainerIcon';
import { BrandIcon } from './BrandIcon';
import { MotionPopoverPanel } from './MotionPrimitives';
import {
  renderCardComponent,
  computeCardRegistryMetrics,
  CardRenderProps,
  CardRegistryComputedMetrics,
} from './CardRegistry';
import { ErrorBoundary } from './ErrorBoundary';
import {
  TabActivationContext,
  CardRevealContext,
  usePrefersReducedMotion,
  getPrefersReducedMotion,
  MOTION_DURATIONS_MS,
} from '../lib/motionConfig';
import {
  CARD_DESIGN_RULES,
  CardId,
  CardSize,
  CardHeight,
  DisplayDensity,
  normalizeDensity,
  LayoutConfig,
  DEFAULT_LAYOUT,
  getCardDefinitionsWithDynamicAccounts,
  getCardSize,
  getCardHeight,
  getCardHeightPx,
  getCardColSpanClass,
} from '../layoutConfig';

import type { AppTabId } from '../types';

export type LayoutConfigUpdater = LayoutConfig | ((prev: LayoutConfig) => LayoutConfig);

interface TabCardRendererProps {
  activeTab: AppTabId;
  layoutConfig: LayoutConfig;
  onChangeLayout: (updater: LayoutConfigUpdater, options?: { immediate?: boolean }) => void;
  cardProps: CardRenderProps;
  pageVariants?: any;
  isEditMode: boolean;
  setIsEditMode: (val: boolean) => void;
  isMobile?: boolean;
}

const NON_BRAND_ICON_OPTIONS = CONTAINER_ICON_OPTIONS.filter((o) => !o.isBrand);

const ICON_LABEL_MAP = new Map<string, string>([
  ['', 'Default'],
  ['app_icon', 'App Icon'],
  ...NON_BRAND_ICON_OPTIONS.map((o): [string, string] => [o.id, o.label]),
]);

const SIZE_BADGE_LABELS: Record<CardSize, string> = {
  small: '1/3',
  medium: '1/2',
  large: 'Full',
};

const CardLazyFallback: React.FC = () => (
  <div className="w-full h-full p-4 flex flex-col justify-between" aria-hidden="true">
    <div className="flex items-center justify-between gap-2">
      <div className="skeleton-shimmer h-3.5 w-28 rounded-[4px]" />
      <div className="skeleton-shimmer h-6 w-6 rounded-full" />
    </div>
    <div className="skeleton-shimmer h-7 w-36 rounded-[5px] my-auto" />
    <div className="skeleton-shimmer h-3 w-24 rounded-[4px]" />
  </div>
);

/**
 * Only these card bodies render additional controls when Settings (isEditMode) is toggled.
 * All other card bodies skip re-rendering completely when toggling Settings ON/OFF.
 */
function cardBodyUsesEditMode(cardId: string): boolean {
  return (
    cardId === 'ov_spending_category' ||
    cardId === 'spend_category_pie' ||
    cardId === 'nw_assets_liabilities_history' ||
    cardId === 'cash_monthly_trend' ||
    cardId === 'inv_portfolio_trend' ||
    cardId === 'ret_portfolio_trend' ||
    cardId === 'inv_retirement_bento' ||
    cardId === 'ret_bento_breakdown' ||
    cardId === 'inv_retirement_projection' ||
    cardId === 'ret_projection_calculator' ||
    cardId === 'rental_property_overview' ||
    cardId.endsWith('_account_balance_history')
  );
}

/**
 * Identifies cards that render a Recharts chart or graphical flow diagram at the given height,
 * allowing mobile viewports to allocate chart-friendly floors without bloating sparse list/KPI cards.
 */
function isGraphicOrChartCard(cardId: string, height: CardHeight): boolean {
  if (height <= 1) return false;
  if (cardId.endsWith('_account_balance_history')) return true;
  if (cardId.endsWith('_sankey')) return true;
  if (
    cardId === 'nw_projection_10yr' ||
    cardId === 'nw_assets_liabilities_history' ||
    cardId === 'cash_monthly_trend' ||
    cardId === 'inv_portfolio_trend' ||
    cardId === 'inv_retirement_bento' ||
    cardId === 'inv_retirement_projection' ||
    cardId === 'ret_portfolio_trend' ||
    cardId === 'ret_bento_breakdown' ||
    cardId === 'ret_projection_calculator' ||
    cardId === 'spend_trend_overlays' ||
    cardId === 'income_card_salary' ||
    cardId === 'income_card_salary_saahir' ||
    cardId === 'income_card_salary_yasmeen' ||
    cardId === 'rental_cashflow_trend' ||
    cardId === 'rental_equity_over_time' ||
    cardId === 'goals_freedom_target' ||
    cardId === 'goals_cashflow_projection_chart'
  ) {
    return true;
  }
  if (
    height >= 3 &&
    (cardId === 'ov_financial_health_score' ||
      cardId === 'ov_budget_pacing_meter' ||
      cardId === 'inv_asset_allocation_targets' ||
      cardId === 'inv_dividend_calendar' ||
      cardId === 'nw_card_total_assets' ||
      cardId === 'nw_card_total_liabilities' ||
      cardId === 'nw_liquid_vs_illiquid_ratio' ||
      cardId === 'spend_50_30_20_diagnostic' ||
      cardId === 'income_streams_diversification' ||
      cardId === 'income_paycheck_splitter' ||
      cardId === 'goals_goal_breakdown')
  ) {
    return true;
  }
  return false;
}

interface MemoizedCardBodyProps {
  cardId: string;
  cardProps: CardRenderProps;
  sharedMetrics: CardRegistryComputedMetrics;
  height: CardHeight;
  size: CardSize;
  activeDensity: DisplayDensity;
  isMobile: boolean;
  bodyEditMode: boolean;
  customTitle?: string;
  customIcon?: string;
  activeTitle: string;
}

const MemoizedCardBody = React.memo<MemoizedCardBodyProps>(
  function MemoizedCardBody({
    cardId,
    cardProps,
    sharedMetrics,
    height,
    size,
    activeDensity,
    isMobile,
    bodyEditMode,
    customTitle,
    customIcon,
    activeTitle,
  }) {
    const mergedProps = useMemo<CardRenderProps>(() => {
      return {
        ...cardProps,
        isEditMode: bodyEditMode,
        isMobile,
        layoutDensity: activeDensity,
        customTitles: customTitle !== undefined ? { [cardId]: customTitle } : {},
        customIcons: customIcon !== undefined ? { [cardId]: customIcon } : {},
      };
    }, [cardProps, bodyEditMode, isMobile, activeDensity, cardId, customTitle, customIcon]);

    const rendered = renderCardComponent(cardId, mergedProps, height, size, sharedMetrics);
    if (!rendered) return null;

    return (
      <div
        className={clsx(
          "w-full flex-1 min-h-0 overflow-hidden flex flex-col",
          isMobile
            ? "[&>*]:flex-1 [&>*]:min-h-0 [&>*]:overflow-hidden"
            : "[&>*]:h-full [&>*]:max-h-full [&>*]:min-h-0 [&>*]:overflow-hidden"
        )}
        style={{ contain: 'layout style' }}
      >
        <ErrorBoundary cardId={cardId} cardTitle={activeTitle}>
          <Suspense fallback={<CardLazyFallback />}>
            <div
              className={clsx(
                "pf-card-body-enter w-full flex flex-col min-h-0 overflow-hidden",
                isMobile
                  ? "flex-1 [&>*]:flex-1 [&>*]:min-h-0 [&>*]:overflow-hidden"
                  : "h-full [&>*]:h-full [&>*]:max-h-full [&>*]:min-h-0 [&>*]:overflow-hidden"
              )}
            >
              {rendered}
            </div>
          </Suspense>
        </ErrorBoundary>
      </div>
    );
  }
);

interface MemoizedCardSlotProps {
  cardId: string;
  index: number;
  totalVisibleCards: number;
  size: CardSize;
  height: CardHeight;
  activeDensity: DisplayDensity;
  isEditMode: boolean;
  isMobile: boolean;
  mobileTwoUp: boolean;
  activeTitle: string;
  customTitle?: string;
  hasCustomTitle: boolean;
  activeIconId?: string;
  hasCustomIcon: boolean;
  isDragging: boolean;
  isDragOver: boolean;
  dropPosition: 'before' | 'after';
  cardProps: CardRenderProps;
  sharedMetrics: CardRegistryComputedMetrics;
  observeBelowFold: (el: Element, onVisible: () => void) => () => void;
  onDragStart: (e: React.DragEvent, index: number, cardTitle: string) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
  onTouchStart: (e: React.TouchEvent, index: number, cardTitle: string) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  onTouchCancel: () => void;
  onOpenPositionPicker: (cardId: CardId, index: number, rect: DOMRect) => void;
  onOpenIconPicker: (cardId: CardId, activeIconId: string | undefined, rect: DOMRect) => void;
  onMoveToTop: (cardId: CardId) => void;
  onMoveCard: (cardId: CardId, direction: 'up' | 'down') => void;
  onMoveToBottom: (cardId: CardId) => void;
  onTitleChange: (cardId: CardId, newTitle: string) => void;
  onResetTitle: (cardId: CardId) => void;
  onCardSizeChange: (cardId: CardId, newSize: CardSize) => void;
  onCardHeightChange: (cardId: CardId, newHeight: CardHeight) => void;
  onHideCard: (cardId: CardId) => void;
}

const MemoizedCardSlot = React.memo<MemoizedCardSlotProps>(
  function MemoizedCardSlot({
    cardId,
    index,
    totalVisibleCards,
    size,
    height,
    activeDensity,
    isEditMode,
    isMobile,
    mobileTwoUp,
    activeTitle,
    customTitle,
    hasCustomTitle,
    activeIconId,
    hasCustomIcon,
    isDragging,
    isDragOver,
    dropPosition,
    cardProps,
    sharedMetrics,
    observeBelowFold,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    onOpenPositionPicker,
    onOpenIconPicker,
    onMoveToTop,
    onMoveCard,
    onMoveToBottom,
    onTitleChange,
    onResetTitle,
    onCardSizeChange,
    onCardHeightChange,
    onHideCard,
  }) {
    const heightPx = getCardHeightPx(height, activeDensity);
    const colSpan = getCardColSpanClass(size, { mobileTwoUp });
    const isFirst = index === 0;
    const isLast = index === totalVisibleCards - 1;
    const bodyEditMode = isEditMode && cardBodyUsesEditMode(cardId);
    const activeIconLabel = ICON_LABEL_MAP.get(activeIconId || '') || 'Default';

    // Viewport-aware reveal orchestration synchronized with Keep-Alive tab activations:
    // - Above-the-fold cards animate shell entrance (data-card-enter) + charts/meters/odometers (data-card-wave)
    //   with chart/odometer delays offset AFTER card entrance begins so stagger never masks inner animations.
    // - Below-the-fold cards wait cleanly on the tab's shared IntersectionObserver and trigger charts/meters/odometers
    //   (without flashing the card shell to opacity 0) the instant they enter the viewport.
    // - Transient CSS animation attributes clear after settling so timeframe toggles / window resize never replay.
    const { wave: tabWave, isActive: isTabActive } = useContext(TabActivationContext);
    const prefersReducedMotion = usePrefersReducedMotion();
    const cardRef = useRef<HTMLDivElement | null>(null);
    const indexRef = useRef<number>(index);
    indexRef.current = index;
    const lastHandledWaveRef = useRef<number>(0);

    const [revealState, setRevealState] = useState<{
      enterWave: number;
      chartWave: number;
      odometerWave: number;
      cardDelayMs: number;
      contentDelayMs: number;
    }>({
      enterWave: 0,
      chartWave: 0,
      odometerWave: 0,
      cardDelayMs: 0,
      contentDelayMs: 0,
    });

    useLayoutEffect(() => {
      if (!isTabActive) {
        setRevealState((cur) =>
          cur.enterWave === 0 && cur.chartWave === 0
            ? cur
            : { ...cur, enterWave: 0, chartWave: 0 }
        );
        return;
      }
      if (prefersReducedMotion || tabWave <= 0) {
        lastHandledWaveRef.current = tabWave;
        setRevealState({
          enterWave: 0,
          chartWave: 0,
          odometerWave: 0,
          cardDelayMs: 0,
          contentDelayMs: 0,
        });
        return;
      }
      if (lastHandledWaveRef.current === tabWave) {
        return;
      }
      lastHandledWaveRef.current = tabWave;

      let settleTimer: number | null = null;
      let unobserve: (() => void) | null = null;

      const scheduleSettle = (waveNum: number, delayMs: number) => {
        if (settleTimer !== null) window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          setRevealState((cur) =>
            cur.chartWave === waveNum || cur.enterWave === waveNum
              ? { ...cur, enterWave: 0, chartWave: 0 }
              : cur
          );
        }, delayMs + 1450);
      };

      const el = cardRef.current;
      const vwHeight = typeof window !== 'undefined' ? window.innerHeight : 900;
      const rect = el ? el.getBoundingClientRect() : null;
      const isCurrentlyVisible =
        !rect ||
        typeof IntersectionObserver === 'undefined' ||
        (rect.height > 0 && rect.top < vwHeight + 24 && rect.bottom > -24);

      if (isCurrentlyVisible) {
        const isWarmRevisit = tabWave > 1 && !CARD_DESIGN_RULES.motion.replayShellOnWarmRevisit;
        const stagger = isWarmRevisit ? 0 : Math.min(indexRef.current, 5);
        const cardDelayMs = stagger * 20;
        const contentDelayMs = isWarmRevisit ? 24 : cardDelayMs + 48;
        setRevealState({
          enterWave: isWarmRevisit ? 0 : tabWave,
          chartWave: tabWave,
          odometerWave: tabWave,
          cardDelayMs,
          contentDelayMs,
        });
        scheduleSettle(tabWave, contentDelayMs);
      } else if (el) {
        // Below the fold: keep shell visible (no opacity-0 flash), arm charts/meters/odometers until scrolled in
        setRevealState((cur) => ({
          ...cur,
          enterWave: 0,
          chartWave: 0,
          cardDelayMs: 0,
          contentDelayMs: 55,
        }));
        unobserve = observeBelowFold(el, () => {
          setRevealState({
            enterWave: 0,
            chartWave: tabWave,
            odometerWave: tabWave,
            cardDelayMs: 0,
            contentDelayMs: 55,
          });
          scheduleSettle(tabWave, 55);
        });
      }

      return () => {
        if (unobserve) unobserve();
        if (settleTimer !== null) window.clearTimeout(settleTimer);
      };
    }, [tabWave, isTabActive, prefersReducedMotion, observeBelowFold]);

    const cardRevealValue = useMemo(
      () => ({ wave: revealState.odometerWave, delayMs: revealState.contentDelayMs }),
      [revealState.odometerWave, revealState.contentDelayMs]
    );

    const cardEnterAttr =
      revealState.enterWave > 0 ? (revealState.enterWave % 2 === 1 ? 'a' : 'b') : undefined;
    const cardWaveAttr =
      revealState.chartWave > 0 ? (revealState.chartWave % 2 === 1 ? 'a' : 'b') : undefined;

    // In Mobile, scale base heights by card category (Option A full-width H1, non-chart flow, or chart/graphic)
    // and active density so sparse cards hug content cleanly while chart cards keep balanced proportions.
    let baseHeightPx = heightPx;
    if (isMobile) {
      const hasChart = isGraphicOrChartCard(cardId, height);
      if (height === 1) {
        if (CARD_DESIGN_RULES.mobile.singleColumnStack) {
          baseHeightPx = CARD_DESIGN_RULES.mobile.h1MinHeightPx[activeDensity];
        } else if (activeDensity === 'compact') {
          baseHeightPx = mobileTwoUp ? 86 : 92;
        } else if (activeDensity === 'spacious') {
          baseHeightPx = mobileTwoUp ? 110 : 120;
        } else {
          baseHeightPx = mobileTwoUp ? 96 : 104;
        }
      } else if (hasChart) {
        if (activeDensity === 'compact') {
          baseHeightPx = height === 2 ? 224 : height === 3 ? 304 : 376;
        } else if (activeDensity === 'spacious') {
          baseHeightPx = height === 2 ? 276 : height === 3 ? 374 : 460;
        } else {
          baseHeightPx = height === 2 ? 248 : height === 3 ? 338 : 416;
        }
      } else if (cardId === 'nw_card_total_assets') {
        // Reserve accurate mobile height for lazy-loaded Total Assets breakdown to keep mobile CLS < 0.02
        baseHeightPx = activeDensity === 'compact' ? 192 : activeDensity === 'spacious' ? 232 : 208;
      } else if (cardId === 'nw_card_total_liabilities') {
        // Reserve accurate mobile height for lazy-loaded Total Liabilities breakdown to keep mobile CLS < 0.02
        baseHeightPx = activeDensity === 'compact' ? 144 : activeDensity === 'spacious' ? 174 : 156;
      } else {
        // Non-chart stacked H2-H4 cards size naturally to content with clean density floors
        if (activeDensity === 'compact') baseHeightPx = 104;
        else if (activeDensity === 'spacious') baseHeightPx = 132;
        else baseHeightPx = 116;
      }
    }

    // In Edit Mode, allocate exact extra height (40px) for the single-row control header.
    const effectiveHeightPx = isEditMode
      ? baseHeightPx + 40
      : (isMobile && hasCustomIcon ? baseHeightPx + 22 : baseHeightPx);

    return (
      <div
        ref={cardRef}
        data-card-id={cardId}
        data-card-height={height}
        data-card-size={size}
        data-card-index={index}
        data-card-enter={cardEnterAttr}
        data-card-wave={cardWaveAttr}
        data-edit-mode={isEditMode ? 'true' : undefined}
        data-dragging={isDragging ? 'true' : undefined}
        draggable={isEditMode}
        onDragStart={isEditMode ? (e) => onDragStart(e, index, activeTitle) : undefined}
        onDragOver={isEditMode ? (e) => onDragOver(e, index) : undefined}
        onDrop={isEditMode ? (e) => onDrop(e, index) : undefined}
        onDragEnd={isEditMode ? onDragEnd : undefined}
        className={clsx(
          colSpan,
          "bento-card @container/card group relative rounded-[var(--pf-radius-card)] border flex flex-col overflow-hidden bg-[var(--pf-surface)]",
          isEditMode
            ? "border-[var(--pf-accent)]/60 select-none ring-1 ring-[var(--pf-accent)]/30"
            : "border-[var(--pf-border)] hover:border-[var(--pf-border-strong)]",
          isDragging && "opacity-25 scale-[0.98] ring-2 ring-dashed ring-[var(--pf-accent)] shadow-inner z-10",
          isDragOver && "ring-2 ring-[var(--pf-accent)] bg-[var(--pf-accent-bg)] shadow-2xl z-20"
        )}
        style={
          {
            gridRow: isMobile ? 'auto' : `span ${height} / span ${height}`,
            height: isMobile ? 'auto' : '100%',
            minHeight: `${effectiveHeightPx}px`,
            '--card-stagger': Math.min(index, 5),
            '--card-enter-delay': `${revealState.cardDelayMs}ms`,
            '--card-chart-delay': `${revealState.contentDelayMs}ms`,
          } as React.CSSProperties
        }
      >
        {/* Precision Drop Indicator Bars with Location Pill */}
        {isDragOver && dropPosition === 'before' && (
          <div className="pf-drop-indicator absolute -top-1.5 left-0 right-0 z-40 flex items-center justify-center pointer-events-none">
            <div className="w-full h-1 bg-[var(--pf-accent)] rounded-full shadow-[0_0_12px_var(--pf-accent)]" />
            <span className="absolute -top-3 bg-[var(--pf-accent)] text-white font-bold text-[9px] px-2 py-0.5 rounded-[4px] shadow-xl flex items-center gap-1">
              <ArrowUp className="w-2.5 h-2.5" />
              <span>Place before #{index + 1}</span>
            </span>
          </div>
        )}
        {isDragOver && dropPosition === 'after' && (
          <div className="pf-drop-indicator absolute -bottom-1.5 left-0 right-0 z-40 flex items-center justify-center pointer-events-none">
            <div className="w-full h-1 bg-[var(--pf-accent)] rounded-full shadow-[0_0_12px_var(--pf-accent)]" />
            <span className="absolute -bottom-3 bg-[var(--pf-accent)] text-white font-bold text-[9px] px-2 py-0.5 rounded-[4px] shadow-xl flex items-center gap-1">
              <ArrowDown className="w-2.5 h-2.5" />
              <span>Place after #{index + 1}</span>
            </span>
          </div>
        )}

        {/* Edit Mode Control Header Bar: Single-line 40px toolbar so H1 cards never wrap or crush */}
        {isEditMode && (
          <div className="pf-editbar-enter h-10 px-2.5 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)] flex flex-nowrap items-center justify-between gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0 z-20">
            {/* Left: Drag Handle, Position Jump Trigger, Rename Title Input with Auto-Save */}
            <div className="flex items-center gap-1.5 min-w-[140px] flex-1 max-w-[290px] sm:max-w-[360px]">
              <div
                draggable={isEditMode}
                onDragStart={(e) => onDragStart(e, index, activeTitle)}
                onTouchStart={(e) => onTouchStart(e, index, activeTitle)}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                onTouchCancel={onTouchCancel}
                className="cursor-grab active:cursor-grabbing p-1 rounded-[6px] text-[var(--pf-accent-ink)] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/30 hover:border-[var(--pf-accent)]/60 transition-colors shrink-0 active:scale-95 touch-none"
                title="Click & drag or touch & drag to reorder"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>

              {/* Lightweight Position Jump Trigger (opens shared portaled popover) */}
              <button
                type="button"
                aria-haspopup="listbox"
                aria-label={`Jump ${activeTitle || cardId} to card position`}
                title={`Current position #${index + 1}. Click to jump to any position.`}
                onClick={(e) => onOpenPositionPicker(cardId, index, e.currentTarget.getBoundingClientRect())}
                className="bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-[4px] border border-[var(--pf-border)] cursor-pointer transition-colors outline-none text-center inline-flex items-center gap-0.5 shrink-0"
              >
                <span>#{index + 1}</span>
                <ChevronDown className="w-2.5 h-2.5 opacity-70" />
              </button>

              <div className="relative flex items-center w-full min-w-[90px]">
                <input
                  type="text"
                  value={activeTitle}
                  aria-label={`Rename ${activeTitle || cardId} card`}
                  onChange={(e) => onTitleChange(cardId, e.target.value)}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) {
                      onResetTitle(cardId);
                    }
                  }}
                  placeholder="Rename card title..."
                  title="Rename card title (auto-saved)"
                  className="no-drag w-full text-xs font-semibold text-[var(--pf-ink)] bg-[var(--pf-surface)] border border-[var(--pf-border)] focus:border-[var(--pf-accent)] rounded-[6px] pl-6 pr-6 py-0.5 transition-colors outline-none"
                />
                <Pencil className="w-3 h-3 text-[var(--pf-ink-muted)] absolute left-2 pointer-events-none" />
                {hasCustomTitle && (
                  <button
                    type="button"
                    onClick={() => onResetTitle(cardId)}
                    aria-label="Reset card title to default"
                    className="absolute right-1.5 p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] rounded cursor-pointer"
                    title="Reset title to default"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Right: Width, Height (1-4), Move, Hide */}
            <div className="flex items-center gap-1 flex-nowrap shrink-0">
              {/* Lightweight Container Icon Trigger (opens shared portaled popover) */}
              <button
                type="button"
                aria-haspopup="listbox"
                aria-label={`Choose container icon for ${activeTitle || cardId}`}
                title="Select container icon for this card"
                onClick={(e) => onOpenIconPicker(cardId, activeIconId, e.currentTarget.getBoundingClientRect())}
                className="flex items-center gap-1 bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] px-1.5 py-0.5 rounded-[6px] border border-[var(--pf-border)] max-w-[104px] shrink-0 text-[10px] font-semibold text-[var(--pf-ink)] cursor-pointer transition-colors"
              >
                <ContainerIcon iconId={activeIconId} className="w-3 h-3 text-[var(--pf-accent-ink)] shrink-0" />
                <span className="truncate max-w-[60px]">{activeIconLabel}</span>
                <ChevronDown className="w-2.5 h-2.5 text-[var(--pf-ink-muted)] shrink-0" />
              </button>

              {/* Width buttons */}
              <div className="flex items-center bg-[var(--pf-surface)] p-0.5 rounded-[6px] border border-[var(--pf-border)] shrink-0">
                <span className="text-[10px] font-medium text-[var(--pf-ink-muted)] px-1 hidden xl:inline">W:</span>
                {(['small', 'medium', 'large'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onCardSizeChange(cardId, sz)}
                    aria-label={sz === 'small' ? 'Small width (1/3)' : sz === 'medium' ? 'Medium width (1/2)' : 'Large width (Full)'}
                    className={clsx(
                      "px-1.5 py-0.5 rounded-[4px] text-[10px] font-medium transition-colors cursor-pointer",
                      size === sz
                        ? "bg-[var(--pf-accent)] text-white font-semibold"
                        : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
                    )}
                    title={sz === 'small' ? 'Small width (1/3)' : sz === 'medium' ? 'Medium width (1/2)' : 'Large width (Full)'}
                  >
                    {SIZE_BADGE_LABELS[sz]}
                  </button>
                ))}
              </div>

              {/* Height buttons (1, 2, 3, 4) */}
              <div className="flex items-center bg-[var(--pf-surface)] p-0.5 rounded-[6px] border border-[var(--pf-border)] shrink-0">
                <span className="text-[10px] font-medium text-[var(--pf-ink-muted)] px-1 hidden xl:inline">H:</span>
                {([1, 2, 3, 4] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onCardHeightChange(cardId, h)}
                    aria-label={`Height ${h}`}
                    className={clsx(
                      "px-1.5 py-0.5 rounded-[4px] text-[10px] font-medium transition-colors cursor-pointer",
                      height === h
                        ? "bg-[var(--pf-pos)] text-white font-semibold"
                        : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
                    )}
                    title={
                      h === 1
                        ? "Height 1 (Matches Net Worth card ~115px)"
                        : `Height ${h} (${getCardHeightPx(h)}px)`
                    }
                  >
                    {h}
                  </button>
                ))}
              </div>

              {/* Move Nudgers with Jump to First & Jump to Last */}
              <div className="flex items-center gap-0.5 bg-[var(--pf-surface)] p-0.5 rounded-[6px] border border-[var(--pf-border)] shrink-0">
                <button
                  type="button"
                  onClick={() => onMoveToTop(cardId)}
                  disabled={isFirst}
                  aria-label="Jump to first position"
                  className={clsx(
                    "w-5 h-5 rounded-[4px] flex items-center justify-center transition-colors",
                    isFirst
                      ? "text-[var(--pf-ink-muted)]/35 cursor-not-allowed"
                      : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
                  )}
                  title="Jump to very first position (#1)"
                >
                  <ChevronsLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveCard(cardId, 'up')}
                  disabled={isFirst}
                  aria-label="Move card earlier"
                  className={clsx(
                    "w-5 h-5 rounded-[4px] flex items-center justify-center transition-colors",
                    isFirst
                      ? "text-[var(--pf-ink-muted)]/35 cursor-not-allowed"
                      : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
                  )}
                  title="Move card left / earlier in layout"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveCard(cardId, 'down')}
                  disabled={isLast}
                  aria-label="Move card later"
                  className={clsx(
                    "w-5 h-5 rounded-[4px] flex items-center justify-center transition-colors",
                    isLast
                      ? "text-[var(--pf-ink-muted)]/35 cursor-not-allowed"
                      : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
                  )}
                  title="Move card right / later in layout"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveToBottom(cardId)}
                  disabled={isLast}
                  aria-label="Jump to last position"
                  className={clsx(
                    "w-5 h-5 rounded-[4px] flex items-center justify-center transition-colors",
                    isLast
                      ? "text-[var(--pf-ink-muted)]/35 cursor-not-allowed"
                      : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
                  )}
                  title={`Jump to very last position (#${totalVisibleCards})`}
                >
                  <ChevronsRight className="w-3 h-3" />
                </button>
              </div>

              {/* Hide button */}
              <button
                type="button"
                onClick={() => onHideCard(cardId)}
                aria-label={`Hide ${activeTitle || cardId} card`}
                className="p-1 rounded-[6px] border border-[var(--pf-ochre)]/30 bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] hover:opacity-85 text-[10px] transition-opacity cursor-pointer shrink-0"
                title="Hide card from dashboard"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Custom Icon Bar when not in edit mode (only shown when a custom icon is selected, avoiding duplicate title bars) */}
        {!isEditMode && hasCustomIcon && (
          <div className="px-3.5 py-1 bg-[var(--pf-surface-alt)] border-b border-[var(--pf-border)] flex items-center justify-between z-10 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ContainerIcon iconId={activeIconId} className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">
                {activeTitle}
              </span>
            </div>
            {activeIconId === 'app_icon' && (
              <span className="text-[10px] text-[var(--pf-pos-ink)] font-medium shrink-0 bg-[var(--pf-pos-bg)] px-1.5 py-0.5 rounded-[4px] border border-[var(--pf-pos)]/25 flex items-center gap-1">
                <BrandIcon showContainer={false} className="w-2.5 h-2.5 text-[var(--pf-pos-ink)]" />
                App Icon
              </span>
            )}
          </div>
        )}

        {/* Card Content clipped without creating nested vertical scrollbars (Zero Nested Scrolling Rule) */}
        <CardRevealContext.Provider value={cardRevealValue}>
          <MemoizedCardBody
            cardId={cardId}
            cardProps={cardProps}
            sharedMetrics={sharedMetrics}
            height={height}
            size={size}
            activeDensity={activeDensity}
            isMobile={isMobile}
            bodyEditMode={bodyEditMode}
            customTitle={customTitle}
            customIcon={activeIconId}
            activeTitle={activeTitle}
          />
        </CardRevealContext.Provider>
      </div>
    );
  }
);

export const TabCardRenderer = React.memo(function TabCardRenderer({
  activeTab,
  layoutConfig,
  onChangeLayout,
  cardProps,
  isEditMode,
  isMobile: isMobileProp,
}: TabCardRendererProps) {
  // Single shared IntersectionObserver per tab for below-the-fold card reveals (zero per-card observer bloat)
  const { isActive: isTabActive } = useContext(TabActivationContext);
  const revealObserverRef = useRef<IntersectionObserver | null>(null);
  const revealCallbacksRef = useRef<Map<Element, () => void>>(new Map());

  useEffect(() => {
    if (!isTabActive) {
      if (revealObserverRef.current) {
        revealObserverRef.current.disconnect();
        revealObserverRef.current = null;
      }
      revealCallbacksRef.current.clear();
    }
  }, [isTabActive]);

  useEffect(() => {
    return () => {
      if (revealObserverRef.current) {
        revealObserverRef.current.disconnect();
        revealObserverRef.current = null;
      }
      revealCallbacksRef.current.clear();
    };
  }, []);

  const observeBelowFold = useCallback((el: Element, onVisible: () => void) => {
    if (typeof IntersectionObserver === 'undefined') {
      onVisible();
      return () => {};
    }
    if (!revealObserverRef.current) {
      revealObserverRef.current = new IntersectionObserver(
        (entries, obs) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const cb = revealCallbacksRef.current.get(entry.target);
            revealCallbacksRef.current.delete(entry.target);
            obs.unobserve(entry.target);
            if (cb) cb();
          }
        },
        { threshold: 0.02, rootMargin: '0px' }
      );
    }
    revealCallbacksRef.current.set(el, onVisible);
    revealObserverRef.current.observe(el);
    return () => {
      revealCallbacksRef.current.delete(el);
      revealObserverRef.current?.unobserve(el);
    };
  }, []);

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [dropPosition, setDropPosition] = useState<'before' | 'after'>('before');
  const [touchDragState, setTouchDragState] = useState<{
    active: boolean;
    fromIndex: number;
    currentX: number;
    currentY: number;
    title: string;
  } | null>(null);
  const pickerListboxRef = useRef<HTMLDivElement | null>(null);
  const [activePicker, setActivePicker] = useState<{
    type: 'position' | 'icon';
    cardId: CardId;
    index: number;
    activeIconId?: string;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!isEditMode) {
      setActivePicker(null);
    }
  }, [isEditMode]);

  useEffect(() => {
    if (!activePicker) return;
    const handleDismissKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setActivePicker(null);
      }
    };
    const handleDismissResize = () => setActivePicker(null);
    const handleDismissScroll = (e: Event) => {
      const target = e.target;
      if (pickerListboxRef.current && target instanceof Node && pickerListboxRef.current.contains(target)) {
        return;
      }
      setActivePicker(null);
    };
    window.addEventListener('keydown', handleDismissKey, true);
    window.addEventListener('resize', handleDismissResize);
    window.addEventListener('scroll', handleDismissScroll, true);
    return () => {
      window.removeEventListener('keydown', handleDismissKey, true);
      window.removeEventListener('resize', handleDismissResize);
      window.removeEventListener('scroll', handleDismissScroll, true);
    };
  }, [activePicker]);

  const [fallbackIsMobile, setFallbackIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    if (isMobileProp !== undefined) return;
    const handleResize = () => {
      const next = window.innerWidth < 768;
      setFallbackIsMobile((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMobileProp]);
  const isMobile = isMobileProp ?? fallbackIsMobile;

  const currentTabConfig = layoutConfig[activeTab] || DEFAULT_LAYOUT[activeTab] || DEFAULT_LAYOUT.overview;
  const activeDensity: DisplayDensity = normalizeDensity(currentTabConfig.layoutDensity);

  const tabDefs = useMemo(
    () =>
      getCardDefinitionsWithDynamicAccounts(
        activeTab,
        cardProps.accounts || [],
        (cardProps as any).classifications || {}
      ),
    [activeTab, cardProps.accounts, (cardProps as any).classifications]
  );

  const tabDefsById = useMemo(() => {
    const map = new Map<string, (typeof tabDefs)[number]>();
    for (const def of tabDefs) {
      map.set(def.id, def);
    }
    return map;
  }, [tabDefs]);

  // Compute shared CardRegistry financial aggregates ONCE per data update instead of once per card
  const sharedMetrics = useMemo(() => computeCardRegistryMetrics(cardProps), [cardProps]);

  // Ensure any newly added dynamic account cards or newly created default cards are integrated into cardOrder
  const { mergedOrder, visibleCards, hiddenCards } = useMemo(() => {
    const allCardIds = tabDefs.map((d) => d.id);
    const existingOrder = currentTabConfig.cardOrder || [];
    const existingHidden = new Set(currentTabConfig.hiddenCards || []);

    const orderCopy = [...existingOrder];
    const orderSet = new Set(orderCopy);
    for (const id of allCardIds) {
      if (!orderSet.has(id) && !existingHidden.has(id)) {
        if (id.startsWith('acc_')) {
          orderCopy.unshift(id);
        } else {
          orderCopy.push(id);
        }
        orderSet.add(id);
      }
    }

    const validCardIdsSet = new Set(allCardIds);
    const vis = orderCopy.filter((id) => !existingHidden.has(id) && validCardIdsSet.has(id));
    const hid = (currentTabConfig.hiddenCards || []).filter((id) => validCardIdsSet.has(id));
    return { mergedOrder: orderCopy, visibleCards: vis, hiddenCards: hid };
  }, [tabDefs, currentTabConfig.cardOrder, currentTabConfig.hiddenCards]);

  // Keep refs to latest drag/order state so MemoizedCardSlot callback props never change reference
  const latestStateRef = useRef({
    activeTab,
    mergedOrder,
    visibleCards,
    draggedIndex,
    dragOverIndex,
    dropPosition,
    touchDragState,
    isEditMode,
  });
  latestStateRef.current = {
    activeTab,
    mergedOrder,
    visibleCards,
    draggedIndex,
    dragOverIndex,
    dropPosition,
    touchDragState,
    isEditMode,
  };

  // M14: GPU FLIP card reorder glide (tracks displaced cards smoothly on arrow, position picker, or drop)
  const bentoGridRef = useRef<HTMLDivElement | null>(null);
  const flipRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const visibleCardsOrderKey = visibleCards.join('|');
  const prevFlipOrderKeyRef = useRef<string>(visibleCardsOrderKey);

  const captureFlipRects = useCallback(() => {
    if (!CARD_DESIGN_RULES.motion.enableEditModeFlipReorder || getPrefersReducedMotion()) return;
    const grid = bentoGridRef.current;
    if (!grid) return;
    const next = new Map<string, DOMRect>();
    grid.querySelectorAll<HTMLElement>(':scope > [data-card-id]').forEach((el) => {
      const id = el.dataset.cardId;
      if (id) next.set(id, el.getBoundingClientRect());
    });
    flipRectsRef.current = next;
  }, []);

  useLayoutEffect(() => {
    const prevKey = prevFlipOrderKeyRef.current;
    prevFlipOrderKeyRef.current = visibleCardsOrderKey;
    const prevRects = flipRectsRef.current;
    flipRectsRef.current = new Map();

    if (
      !isEditMode ||
      prevKey === visibleCardsOrderKey ||
      prevRects.size === 0 ||
      getPrefersReducedMotion()
    ) {
      return;
    }

    const grid = bentoGridRef.current;
    if (!grid) return;

    grid.querySelectorAll<HTMLElement>(':scope > [data-card-id]').forEach((el) => {
      const id = el.dataset.cardId;
      if (!id) return;
      const first = prevRects.get(id);
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && typeof el.animate === 'function') {
        el.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: MOTION_DURATIONS_MS.settle,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          }
        );
      }
    });
  }, [visibleCardsOrderKey, isEditMode]);

  // Unified reordering core logic with before/after positioning support
  const performReorder = useCallback(
    (fromIndex: number, toIndex: number, position: 'before' | 'after' = 'before') => {
      if (fromIndex === toIndex) return;
      const { activeTab: tab, mergedOrder: curOrder, visibleCards: curVisible } = latestStateRef.current;

      const order = [...curOrder];
      const draggedCardId = curVisible[fromIndex];
      const targetCardId = curVisible[toIndex];
      if (!draggedCardId || !targetCardId) return;

      const fromPos = order.indexOf(draggedCardId);
      if (fromPos === -1) return;

      const [movedItem] = order.splice(fromPos, 1);

      let toPos = order.indexOf(targetCardId);
      if (toPos === -1) return;

      if (position === 'after') {
        toPos += 1;
      }

      order.splice(toPos, 0, movedItem);
      captureFlipRects();

      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            cardOrder: order,
          },
        };
      });
    },
    [onChangeLayout, captureFlipRects]
  );

  // Direct HTML5 Drag & Drop handlers
  const handleDragStart = useCallback((e: React.DragEvent, index: number, cardTitle: string) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, select, button, textarea, [role="button"], .no-drag')) {
      e.preventDefault();
      return;
    }

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
    setDraggedIndex(index);
    setDropPosition('before');

    try {
      const ghost = document.createElement('div');
      ghost.style.position = 'fixed';
      ghost.style.top = '-9999px';
      ghost.style.left = '-9999px';
      ghost.style.padding = '8px 14px';
      ghost.style.background = '#2563EB';
      ghost.style.color = '#FFFFFF';
      ghost.style.borderRadius = '10px';
      ghost.style.fontSize = '12px';
      ghost.style.fontWeight = '600';
      ghost.style.boxShadow = '0 10px 25px -5px rgba(37, 99, 235, 0.5)';
      ghost.style.zIndex = '99999';
      ghost.style.pointerEvents = 'none';
      ghost.innerText = `Reordering: ${cardTitle}`;
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 20, 20);
      setTimeout(() => {
        if (document.body.contains(ghost)) {
          document.body.removeChild(ghost);
        }
      }, 0);
    } catch {
      // fallback
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const relX = e.clientX - rect.left;
    const isAfter = relY > rect.height * 0.5 || (relX > rect.width * 0.5 && relY > rect.height * 0.25);
    const position: 'before' | 'after' = isAfter ? 'after' : 'before';

    if (latestStateRef.current.dragOverIndex !== index || latestStateRef.current.dropPosition !== position) {
      setDragOverIndex(index);
      setDropPosition(position);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetIndex: number) => {
      e.preventDefault();
      const { draggedIndex: fromIdx, dropPosition: pos } = latestStateRef.current;
      if (fromIdx !== null && (fromIdx !== targetIndex || pos === 'after')) {
        performReorder(fromIdx, targetIndex, pos);
      }
      setDraggedIndex(null);
      setDragOverIndex(null);
    },
    [performReorder]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }, []);

  // Touch drag handlers for mobile & tablet screens
  const handleTouchStart = useCallback((e: React.TouchEvent, index: number, cardTitle: string) => {
    if (!latestStateRef.current.isEditMode) return;
    const touch = e.touches[0];
    if (!touch) return;
    setDraggedIndex(index);
    setTouchDragState({
      active: true,
      fromIndex: index,
      currentX: touch.clientX,
      currentY: touch.clientY,
      title: cardTitle,
    });
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    const currentTouchState = latestStateRef.current.touchDragState;
    if (!currentTouchState || !currentTouchState.active) return;
    const touch = e.touches[0];
    if (!touch) return;

    setTouchDragState((prev) =>
      prev ? { ...prev, currentX: touch.clientX, currentY: touch.clientY } : null
    );

    const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
    const cardEl = targetEl?.closest('[data-card-index]') as HTMLElement | null;
    if (cardEl) {
      const targetIdx = Number(cardEl.getAttribute('data-card-index'));
      if (!isNaN(targetIdx)) {
        const rect = cardEl.getBoundingClientRect();
        const isAfter = touch.clientY - rect.top > rect.height * 0.5;
        const pos: 'before' | 'after' = isAfter ? 'after' : 'before';
        if (latestStateRef.current.dragOverIndex !== targetIdx || latestStateRef.current.dropPosition !== pos) {
          setDragOverIndex(targetIdx);
          setDropPosition(pos);
        }
      }
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    const { touchDragState: tState, dragOverIndex: overIdx, dropPosition: pos } = latestStateRef.current;
    if (tState && overIdx !== null && (overIdx !== tState.fromIndex || pos === 'after')) {
      performReorder(tState.fromIndex, overIdx, pos);
    }
    setTouchDragState(null);
    setDraggedIndex(null);
    setDragOverIndex(null);
  }, [performReorder]);

  const handleTouchCancel = useCallback(() => {
    setTouchDragState(null);
    setDraggedIndex(null);
    setDragOverIndex(null);
  }, []);

  const handleOpenPositionPicker = useCallback((cardId: CardId, index: number, rect: DOMRect) => {
    setActivePicker((prev) =>
      prev && prev.type === 'position' && prev.cardId === cardId
        ? null
        : {
            type: 'position',
            cardId,
            index,
            top: Math.min(rect.bottom + 4, (typeof window !== 'undefined' ? window.innerHeight : 800) - 240),
            left: Math.min(rect.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 160),
          }
    );
  }, []);

  const handleOpenIconPicker = useCallback((cardId: CardId, activeIconId: string | undefined, rect: DOMRect) => {
    setActivePicker((prev) =>
      prev && prev.type === 'icon' && prev.cardId === cardId
        ? null
        : {
            type: 'icon',
            cardId,
            index: 0,
            activeIconId,
            top: Math.min(rect.bottom + 4, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260),
            left: Math.min(rect.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 200),
          }
    );
  }, []);

  // Nudge card left or right
  const handleMoveCard = useCallback(
    (cardId: CardId, direction: 'up' | 'down') => {
      const curVisible = latestStateRef.current.visibleCards;
      const currentIndex = curVisible.indexOf(cardId);
      if (currentIndex === -1) return;

      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= curVisible.length) return;

      performReorder(currentIndex, targetIndex, direction === 'up' ? 'before' : 'after');
    },
    [performReorder]
  );

  // Direct position jump
  const handleMoveCardToPosition = useCallback(
    (cardId: CardId, targetIndex: number) => {
      const curVisible = latestStateRef.current.visibleCards;
      const currentIndex = curVisible.indexOf(cardId);
      if (currentIndex === -1 || currentIndex === targetIndex) return;
      performReorder(currentIndex, targetIndex, currentIndex < targetIndex ? 'after' : 'before');
    },
    [performReorder]
  );

  // Jump to First position
  const handleMoveToTop = useCallback(
    (cardId: CardId) => {
      const curVisible = latestStateRef.current.visibleCards;
      const currentIndex = curVisible.indexOf(cardId);
      if (currentIndex <= 0) return;
      performReorder(currentIndex, 0, 'before');
    },
    [performReorder]
  );

  // Jump to Last position
  const handleMoveToBottom = useCallback(
    (cardId: CardId) => {
      const curVisible = latestStateRef.current.visibleCards;
      const currentIndex = curVisible.indexOf(cardId);
      if (currentIndex === -1 || currentIndex === curVisible.length - 1) return;
      performReorder(currentIndex, curVisible.length - 1, 'after');
    },
    [performReorder]
  );

  // Size change (Width: small, medium, large)
  const handleCardSizeChange = useCallback(
    (cardId: CardId, newSize: CardSize) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        if (prevTab.cardSizes?.[cardId] === newSize) return prev;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            cardSizes: {
              ...(prevTab.cardSizes || {}),
              [cardId]: newSize,
            },
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Height change (1, 2, 3, 4)
  const handleCardHeightChange = useCallback(
    (cardId: CardId, newHeight: CardHeight) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        if (prevTab.cardHeights?.[cardId] === newHeight) return prev;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            cardHeights: {
              ...(prevTab.cardHeights || {}),
              [cardId]: newHeight,
            },
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Title rename change
  const handleTitleChange = useCallback(
    (cardId: CardId, newTitle: string) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            customTitles: {
              ...(prevTab.customTitles || {}),
              [cardId]: newTitle,
            },
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Reset title to default
  const handleResetTitle = useCallback(
    (cardId: CardId) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        const currentTitles = { ...(prevTab.customTitles || {}) };
        delete currentTitles[cardId];
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            customTitles: currentTitles,
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Icon change
  const handleIconChange = useCallback(
    (cardId: CardId, newIcon: string) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            customIcons: {
              ...(prevTab.customIcons || {}),
              [cardId]: newIcon,
            },
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Set all card container icons in active tab to Application Icon ('app_icon')
  const handleSetAllIconsToApp = useCallback(() => {
    const { activeTab: tab, visibleCards: curVisible } = latestStateRef.current;
    onChangeLayout((prev) => {
      const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
      const currentIcons = { ...(prevTab.customIcons || {}) };
      for (const cardId of curVisible) {
        currentIcons[cardId] = 'app_icon';
      }
      return {
        ...prev,
        [tab]: {
          ...prevTab,
          customIcons: currentIcons,
        },
      };
    });
  }, [onChangeLayout]);

  // Hide card
  const handleHideCard = useCallback(
    (cardId: CardId) => {
      const { activeTab: tab, visibleCards: curVisible } = latestStateRef.current;
      if (curVisible.length <= 1) return; // Prevent blank screen
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        if (prevTab.hiddenCards.includes(cardId)) return prev;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            hiddenCards: [...prevTab.hiddenCards, cardId],
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Restore single hidden card
  const handleRestoreCard = useCallback(
    (cardId: CardId) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            hiddenCards: prevTab.hiddenCards.filter((id) => id !== cardId),
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Restore all hidden cards in tab
  const handleRestoreAll = useCallback(() => {
    const tab = latestStateRef.current.activeTab;
    onChangeLayout((prev) => {
      const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
      return {
        ...prev,
        [tab]: {
          ...prevTab,
          hiddenCards: [],
        },
      };
    });
  }, [onChangeLayout]);

  // Set display density ('compact' | 'comfortable' | 'spacious')
  const handleDensityChange = useCallback(
    (newDensity: DisplayDensity, applyToAll: boolean = false) => {
      const tab = latestStateRef.current.activeTab;
      onChangeLayout((prev) => {
        if (applyToAll) {
          const updatedConfig: LayoutConfig = { ...prev };
          const allTabKeys = Array.from(new Set([...Object.keys(DEFAULT_LAYOUT), ...Object.keys(updatedConfig)]));
          for (const tabKey of allTabKeys) {
            const baseTab = updatedConfig[tabKey] || DEFAULT_LAYOUT[tabKey];
            if (!baseTab) continue;
            updatedConfig[tabKey] = {
              ...DEFAULT_LAYOUT[tabKey],
              ...baseTab,
              layoutDensity: newDensity,
            };
          }
          return updatedConfig;
        }
        const prevTab = prev[tab] || DEFAULT_LAYOUT[tab] || DEFAULT_LAYOUT.overview;
        return {
          ...prev,
          [tab]: {
            ...prevTab,
            layoutDensity: newDensity,
          },
        };
      });
    },
    [onChangeLayout]
  );

  // Option A Mobile Single-Column Stack: when CARD_DESIGN_RULES.mobile.singleColumnStack is true,
  // all cards span col-span-12 below md (768px) across every tab so titles & balances stay readable.
  const mobileTwoUpIndices = useMemo(() => {
    const paired = new Set<number>();
    if (CARD_DESIGN_RULES.mobile.singleColumnStack || isEditMode) return paired;

    let runStart = -1;
    const flushRun = (endExclusive: number) => {
      if (runStart < 0) return;
      const len = endExclusive - runStart;
      if (len >= 2) {
        const pairStart = len % 2 === 1 ? runStart + 1 : runStart;
        for (let k = pairStart; k < endExclusive; k++) {
          paired.add(k);
        }
      }
      runStart = -1;
    };

    for (let i = 0; i < visibleCards.length; i++) {
      const cardId = visibleCards[i];
      const sz = getCardSize(currentTabConfig, cardId);
      const h = getCardHeight(currentTabConfig, cardId);
      if (sz === 'small' && h === 1) {
        if (runStart < 0) runStart = i;
      } else {
        flushRun(i);
      }
    }
    flushRun(visibleCards.length);
    return paired;
  }, [isEditMode, visibleCards, currentTabConfig]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Empty State when all cards hidden */}
      {visibleCards.length === 0 ? (
        <div className="p-12 text-center rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] flex flex-col items-center justify-center gap-3">
          <div className="w-11 h-11 rounded-[8px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-ink-muted)]">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-medium text-base text-[var(--pf-ink)]">All cards in this tab are currently hidden</h4>
            <p className="text-xs text-[var(--pf-ink-sec)] mt-1 max-w-sm">
              Click the button below to restore cards to your dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRestoreAll}
            className="pf-pressable mt-2 px-4 py-2 rounded-[6px] text-xs font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-white transition-opacity cursor-pointer"
          >
            Restore All Cards
          </button>
        </div>
      ) : (
        <>
          {/* Active Dragging Reorder Banner */}
          {isEditMode && (draggedIndex !== null || (touchDragState && touchDragState.active)) && (
            <div className="mb-3.5 p-2.5 px-4 rounded-[8px] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/40 text-[var(--pf-ink)] text-xs flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-[6px] bg-[var(--pf-accent)]/20 border border-[var(--pf-accent)]/30 flex items-center justify-center shrink-0">
                  <Move className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                </div>
                <div>
                  <span className="font-semibold text-[var(--pf-ink)]">
                    Reordering: {(() => {
                      const activeIdx = draggedIndex ?? touchDragState?.fromIndex ?? 0;
                      const activeCardId = visibleCards[activeIdx];
                      if (!activeCardId) return 'Card';
                      const rawActiveTitle = currentTabConfig.customTitles?.[activeCardId];
                      return (typeof rawActiveTitle === 'string' ? rawActiveTitle.trim() : '') || tabDefsById.get(activeCardId)?.title || 'Card';
                    })()}
                  </span>
                  <span className="text-[var(--pf-ink-sec)] text-[11px] block sm:inline sm:ml-2">
                    Drag over any card's top or bottom half to place before or after it
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-mono font-bold bg-[var(--pf-surface)] px-2.5 py-1 rounded-[6px] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/30 shrink-0">
                {dropPosition === 'before' ? '↓ Drop Before' : '↑ Drop After'} Target
              </span>
            </div>
          )}

          {/* Bento Grid with Direct Drag & Drop and Sizing (no layout-property CSS transitions that thrash ResizeObserver) */}
          <div
            ref={bentoGridRef}
            className={clsx(
              "grid grid-cols-12 items-stretch",
              activeDensity === 'compact'
                ? "gap-2.5 sm:gap-3.5"
                : activeDensity === 'spacious'
                ? "gap-4 sm:gap-6"
                : "gap-3 sm:gap-5",
              "grid-flow-dense",
              isMobile
                ? "auto-rows-auto"
                : isEditMode
                ? activeDensity === 'compact'
                  ? "auto-rows-[140px]"
                  : activeDensity === 'spacious'
                  ? "auto-rows-[170px]"
                  : "auto-rows-[155px]"
                : activeDensity === 'compact'
                ? "auto-rows-[100px]"
                : activeDensity === 'spacious'
                ? "auto-rows-[130px]"
                : "auto-rows-[115px]"
            )}
          >
            {visibleCards.map((cardId, index) => {
              const size = getCardSize(currentTabConfig, cardId);
              const height = getCardHeight(currentTabConfig, cardId);
              const isDragging = isEditMode && draggedIndex === index;
              const isDragOver = isEditMode && dragOverIndex === index && draggedIndex !== index;
              const cardDef = tabDefsById.get(cardId);
              const rawCustomTitle = currentTabConfig.customTitles?.[cardId];
              const customTitle = typeof rawCustomTitle === 'string' ? rawCustomTitle : undefined;
              const defaultTitle = cardDef?.title ?? cardId;
              const activeTitle = isEditMode
                ? (customTitle ?? defaultTitle)
                : (customTitle?.trim() || defaultTitle);
              const hasCustomTitle = customTitle !== undefined && customTitle !== defaultTitle;
              const activeIconId = currentTabConfig.customIcons?.[cardId];
              const hasCustomIcon = Boolean(activeIconId);

              return (
                <MemoizedCardSlot
                  key={cardId}
                  cardId={cardId}
                  index={index}
                  totalVisibleCards={visibleCards.length}
                  size={size}
                  height={height}
                  activeDensity={activeDensity}
                  isEditMode={isEditMode}
                  isMobile={isMobile}
                  mobileTwoUp={mobileTwoUpIndices.has(index)}
                  activeTitle={activeTitle}
                  customTitle={customTitle}
                  hasCustomTitle={hasCustomTitle}
                  activeIconId={activeIconId}
                  hasCustomIcon={hasCustomIcon}
                  isDragging={isDragging}
                  isDragOver={isDragOver}
                  dropPosition={dropPosition}
                  cardProps={cardProps}
                  sharedMetrics={sharedMetrics}
                  observeBelowFold={observeBelowFold}
                  onDragStart={handleDragStart}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onDragEnd={handleDragEnd}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchCancel}
                  onOpenPositionPicker={handleOpenPositionPicker}
                  onOpenIconPicker={handleOpenIconPicker}
                  onMoveToTop={handleMoveToTop}
                  onMoveCard={handleMoveCard}
                  onMoveToBottom={handleMoveToBottom}
                  onTitleChange={handleTitleChange}
                  onResetTitle={handleResetTitle}
                  onCardSizeChange={handleCardSizeChange}
                  onCardHeightChange={handleCardHeightChange}
                  onHideCard={handleHideCard}
                />
              );
            })}
          </div>
        </>
      )}

      {/* Hidden Cards Catalog: Lightweight tiles so toggling Settings ON never mounts hidden charts/calculators */}
      {isEditMode && hiddenCards.length > 0 && (
        <div className="mt-8 pt-6 border-t border-dashed border-[var(--pf-border-strong)] space-y-4 select-none pb-16">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-ink-muted)]">
                <EyeOff className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--pf-ink)] flex items-center gap-2">
                  <span>Hidden Cards ({hiddenCards.length})</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] font-normal capitalize">
                    {activeTab} tab
                  </span>
                </h2>
                <p className="text-xs text-[var(--pf-ink-sec)]">
                  These cards are hidden from your active dashboard. Click &quot;Add&quot; on any card below to restore it.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRestoreAll}
              className="px-3 py-1.5 rounded-[6px] border border-[var(--pf-pos)]/35 bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] hover:opacity-90 text-xs font-semibold transition-opacity flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              title="Restore all hidden cards to active dashboard"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Restore All ({hiddenCards.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {hiddenCards.map((cardId) => {
              const size = getCardSize(currentTabConfig, cardId);
              const height = getCardHeight(currentTabConfig, cardId);
              const cardDef = tabDefsById.get(cardId);
              const activeTitle = currentTabConfig.customTitles?.[cardId] ?? cardDef?.title ?? cardId;
              const activeIconId = currentTabConfig.customIcons?.[cardId];

              return (
                <div
                  key={cardId}
                  className="group relative rounded-[var(--pf-radius-card)] border border-dashed border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:border-[var(--pf-accent)]/60 transition-colors duration-150 flex flex-col justify-between p-3.5 gap-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="w-7 h-7 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0 mt-0.5">
                        <ContainerIcon iconId={activeIconId} className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] group-hover:text-[var(--pf-accent-ink)] transition-colors" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">{activeTitle}</span>
                          {cardDef?.category && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] font-normal shrink-0">
                              {cardDef.category}
                            </span>
                          )}
                        </div>
                        {cardDef?.description && (
                          <p className="text-[11px] text-[var(--pf-ink-sec)] mt-1 line-clamp-2 leading-relaxed">
                            {cardDef.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[var(--pf-border)]">
                    <span className="text-[10px] font-mono text-[var(--pf-ink-muted)]">
                      Size: {SIZE_BADGE_LABELS[size]} · H{height}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRestoreCard(cardId)}
                      className="px-2.5 py-1 rounded-[6px] bg-[var(--pf-accent-bg)] hover:bg-[var(--pf-accent)] text-[var(--pf-accent-ink)] hover:text-white border border-[var(--pf-accent)]/30 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                      title="Add this card back to your active dashboard"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Single Portaled Position/Icon Picker (avoids mounting hundreds of hidden <option> nodes per card in Edit Mode) */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {activePicker && (
            <div
              key="edit-picker-backdrop"
              className="fixed inset-0 z-[120]"
              onClick={() => setActivePicker(null)}
            >
              <MotionPopoverPanel
                panelRef={pickerListboxRef}
                role="listbox"
                ariaLabel={activePicker.type === 'position' ? 'Select card position' : 'Select card container icon'}
                onClick={(e) => e.stopPropagation()}
                style={{
                  top: `${Math.max(8, activePicker.top)}px`,
                  left: `${Math.max(8, activePicker.left)}px`,
                }}
                className="fixed z-[121] min-w-[144px] max-w-[210px] max-h-[240px] overflow-y-auto rounded-[var(--pf-radius-menu)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] shadow-2xl p-1"
              >
                {activePicker.type === 'position' ? (
                  Array.from({ length: visibleCards.length }, (_, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      role="option"
                      aria-selected={pIdx === activePicker.index}
                      onClick={() => {
                        handleMoveCardToPosition(activePicker.cardId, pIdx);
                        setActivePicker(null);
                      }}
                      className={clsx(
                        'w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] text-xs font-mono font-semibold flex items-center justify-between cursor-pointer transition-colors',
                        pIdx === activePicker.index
                          ? 'bg-[var(--pf-accent)] text-white'
                          : 'text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                      )}
                    >
                      <span>Position #{pIdx + 1}</span>
                    </button>
                  ))
                ) : (
                  <>
                    {[
                      { id: '', label: 'Default' },
                      { id: 'app_icon', label: 'App Icon' },
                      ...NON_BRAND_ICON_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
                    ].map((opt) => {
                      const isSelected = (activePicker.activeIconId || '') === opt.id;
                      return (
                        <button
                          key={opt.id || 'default'}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            handleIconChange(activePicker.cardId, opt.id);
                            setActivePicker(null);
                          }}
                          className={clsx(
                            'w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors',
                            isSelected
                              ? 'bg-[var(--pf-accent)] text-white font-semibold'
                              : 'text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                          )}
                        >
                          <ContainerIcon iconId={opt.id || undefined} className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </>
                )}
              </MotionPopoverPanel>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Floating Touch Drag Pill for Mobile & Tablet Touch Reordering */}
      {touchDragState && touchDragState.active && (
        <div
          style={{
            left: `${touchDragState.currentX}px`,
            top: `${touchDragState.currentY - 60}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="fixed z-[9999] pointer-events-none px-3.5 py-2 bg-[var(--pf-accent)] text-white font-semibold text-xs rounded-[8px] shadow-2xl flex items-center gap-2 border border-white/20"
        >
          <GripVertical className="w-3.5 h-3.5 animate-pulse" />
          <span className="truncate max-w-[200px]">Moving: {touchDragState.title}</span>
        </div>
      )}
    </div>
  );
});
