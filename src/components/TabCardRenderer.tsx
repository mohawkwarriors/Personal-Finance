import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  GripVertical, EyeOff, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw,
  LayoutGrid, Eye, Plus, Settings, Pencil, Layers, ChevronsLeft, ChevronsRight, Move
} from 'lucide-react';
import clsx from 'clsx';
import { ContainerIcon, CONTAINER_ICON_OPTIONS } from './ContainerIcon';
import { BrandIcon } from './BrandIcon';
import {
  renderCardComponent,
  computeCardRegistryMetrics,
  CardRenderProps,
  CardRegistryComputedMetrics,
} from './CardRegistry';
import { ErrorBoundary } from './ErrorBoundary';
import {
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

export type LayoutConfigUpdater = LayoutConfig | ((prev: LayoutConfig) => LayoutConfig);

interface TabCardRendererProps {
  activeTab: 'overview' | 'networth' | 'cash' | 'investments' | 'retirement' | 'spending' | 'income' | 'rentals' | 'zakat';
  layoutConfig: LayoutConfig;
  onChangeLayout: (updater: LayoutConfigUpdater, options?: { immediate?: boolean }) => void;
  cardProps: CardRenderProps;
  pageVariants: any;
  isEditMode: boolean;
  setIsEditMode: (val: boolean) => void;
}

const NON_BRAND_ICON_OPTIONS = CONTAINER_ICON_OPTIONS.filter((o) => !o.isBrand);

const SIZE_BADGE_LABELS: Record<CardSize, string> = {
  small: '1/3',
  medium: '1/2',
  large: 'Full',
};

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
        className="w-full flex-1 min-h-0 overflow-hidden flex flex-col [&>*]:h-full [&>*]:max-h-full [&>*]:min-h-0 [&>*]:overflow-hidden"
        style={{ contain: 'layout style' }}
      >
        <ErrorBoundary cardId={cardId} cardTitle={activeTitle}>
          {rendered}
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
  themeMode: 'dark' | 'light';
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
  onDragStart: (e: React.DragEvent, index: number, cardTitle: string) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
  onTouchStart: (e: React.TouchEvent, index: number, cardTitle: string) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  onMoveCardToPosition: (cardId: CardId, targetIndex: number) => void;
  onMoveToTop: (cardId: CardId) => void;
  onMoveCard: (cardId: CardId, direction: 'up' | 'down') => void;
  onMoveToBottom: (cardId: CardId) => void;
  onTitleChange: (cardId: CardId, newTitle: string) => void;
  onResetTitle: (cardId: CardId) => void;
  onIconChange: (cardId: CardId, newIcon: string) => void;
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
    themeMode,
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
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onMoveCardToPosition,
    onMoveToTop,
    onMoveCard,
    onMoveToBottom,
    onTitleChange,
    onResetTitle,
    onIconChange,
    onCardSizeChange,
    onCardHeightChange,
    onHideCard,
  }) {
    const heightPx = getCardHeightPx(height, activeDensity);
    const colSpan = getCardColSpanClass(size);
    const isFirst = index === 0;
    const isLast = index === totalVisibleCards - 1;
    const bodyEditMode = isEditMode && cardBodyUsesEditMode(cardId);

    // In Mobile, scale base heights according to active density
    let baseHeightPx = heightPx;
    if (isMobile) {
      if (activeDensity === 'compact') {
        if (height === 1) baseHeightPx = 118;
        else if (height === 2) baseHeightPx = 236;
        else if (height === 3) baseHeightPx = 360;
        else if (height === 4) baseHeightPx = 480;
      } else if (activeDensity === 'spacious') {
        if (height === 1) baseHeightPx = 150;
        else if (height === 2) baseHeightPx = 300;
        else if (height === 3) baseHeightPx = 460;
        else if (height === 4) baseHeightPx = 610;
      } else {
        if (height === 1) baseHeightPx = 136;
        else if (height === 2) baseHeightPx = 266;
        else if (height === 3) baseHeightPx = 411;
        else if (height === 4) baseHeightPx = 545;
      }
    }

    // In Edit Mode, allocate exact extra height for the control header. On desktop, let CSS Grid auto-rows own card height.
    const effectiveHeightPx = isEditMode
      ? baseHeightPx + (isMobile ? 48 : 44)
      : (isMobile && (hasCustomTitle || hasCustomIcon) ? baseHeightPx + 22 : baseHeightPx);

    return (
      <div
        data-card-index={index}
        draggable={isEditMode}
        onDragStart={isEditMode ? (e) => onDragStart(e, index, activeTitle) : undefined}
        onDragOver={isEditMode ? (e) => onDragOver(e, index) : undefined}
        onDrop={isEditMode ? (e) => onDrop(e, index) : undefined}
        onDragEnd={isEditMode ? onDragEnd : undefined}
        className={clsx(
          colSpan,
          "bento-card group relative rounded-2xl border transition-colors duration-150 flex flex-col overflow-hidden",
          isEditMode
            ? themeMode === 'light'
              ? "border-blue-400/80 bg-white shadow-sm select-none ring-2 ring-blue-500/15"
              : "border-blue-500/40 bg-[#111113] shadow-md select-none ring-1 ring-blue-500/25"
            : themeMode === 'light'
            ? "border-black/[0.06] bg-white hover:border-black/[0.11] shadow-[0_1px_3px_rgba(0,0,0,0.03),0_4px_12px_rgba(0,0,0,0.02)]"
            : "border-white/[0.07] bg-[#111113] hover:border-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.4)]",
          isDragging && "opacity-25 scale-[0.98] ring-2 ring-dashed ring-blue-500 shadow-inner z-10",
          isDragOver && "ring-2 ring-blue-500 bg-blue-500/[0.05] shadow-2xl shadow-blue-500/25 z-20"
        )}
        style={{
          gridRow: isMobile ? 'auto' : `span ${height} / span ${height}`,
          height: isMobile ? 'auto' : '100%',
          minHeight: `${effectiveHeightPx}px`,
        }}
      >
        {/* Precision Drop Indicator Bars with Location Pill */}
        {isDragOver && dropPosition === 'before' && (
          <div className="absolute -top-1.5 left-0 right-0 z-40 flex items-center justify-center pointer-events-none">
            <div className="w-full h-1 bg-gradient-to-r from-blue-500 via-indigo-400 to-blue-500 rounded-full shadow-lg shadow-blue-500/60 animate-pulse" />
            <span className="absolute -top-3 bg-blue-600 text-white font-bold text-[9px] px-2 py-0.5 rounded-full border border-blue-400 shadow-xl flex items-center gap-1">
              <ArrowUp className="w-2.5 h-2.5" />
              <span>Place before #{index + 1}</span>
            </span>
          </div>
        )}
        {isDragOver && dropPosition === 'after' && (
          <div className="absolute -bottom-1.5 left-0 right-0 z-40 flex items-center justify-center pointer-events-none">
            <div className="w-full h-1 bg-gradient-to-r from-blue-500 via-indigo-400 to-blue-500 rounded-full shadow-lg shadow-blue-500/60 animate-pulse" />
            <span className="absolute -bottom-3 bg-blue-600 text-white font-bold text-[9px] px-2 py-0.5 rounded-full border border-blue-400 shadow-xl flex items-center gap-1">
              <ArrowDown className="w-2.5 h-2.5" />
              <span>Place after #{index + 1}</span>
            </span>
          </div>
        )}

        {/* Edit Mode Control Header Bar: Only shown when Settings is toggled ON */}
        {isEditMode && (
          <div className="p-2 sm:p-2.5 px-3 border-b border-[#27272A] bg-[#121214] flex flex-wrap items-center justify-between gap-2 flex-shrink-0 z-20">
            {/* Left: Drag Handle, Position Jump Selector, Rename Title Input with Auto-Save */}
            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-[290px] sm:max-w-[360px]">
              <div
                draggable={isEditMode}
                onDragStart={(e) => onDragStart(e, index, activeTitle)}
                onTouchStart={(e) => onTouchStart(e, index, activeTitle)}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                className="cursor-grab active:cursor-grabbing p-1.5 rounded-lg text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 hover:border-blue-500/50 transition-colors shrink-0 active:scale-95 touch-none"
                title="Click & drag or touch & drag to reorder"
              >
                <GripVertical className="w-4 h-4" />
              </div>

              {/* Position Jump Dropdown */}
              <div className="relative flex items-center shrink-0" title={`Current position #${index + 1}. Click to jump to any position.`}>
                <select
                  value={index}
                  onChange={(e) => onMoveCardToPosition(cardId, Number(e.target.value))}
                  className="appearance-none bg-[#27272A] hover:bg-[#3F3F46] focus:bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5] text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border border-[#3F3F46] cursor-pointer transition-colors outline-none text-center"
                >
                  {Array.from({ length: totalVisibleCards }, (_, pIdx) => (
                    <option key={pIdx} value={pIdx} className="bg-[#18181B] text-white">
                      #{pIdx + 1}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative flex items-center w-full min-w-0">
                <input
                  type="text"
                  value={activeTitle}
                  onChange={(e) => onTitleChange(cardId, e.target.value)}
                  placeholder="Rename card title..."
                  title="Rename card title (auto-saved)"
                  className="no-drag w-full text-xs font-semibold text-[#F4F4F5] bg-[#18181B] hover:bg-[#27272A] focus:bg-[#0A0A0C] border border-[#3F3F46] focus:border-blue-400 rounded-md pl-6 pr-6 py-0.5 transition-colors outline-none"
                />
                <Pencil className="w-3 h-3 text-[#A1A1AA] absolute left-2 pointer-events-none" />
                {hasCustomTitle && (
                  <button
                    type="button"
                    onClick={() => onResetTitle(cardId)}
                    className="absolute right-1.5 p-0.5 text-zinc-500 hover:text-rose-400 rounded"
                    title="Reset title to default"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Right: Width, Height (1-4), Move, Hide */}
            <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
              {/* Container Icon selector */}
              <div className="flex items-center bg-[#1A1A1E] p-0.5 rounded-lg border border-[#27272A]" title="Select container icon for this card">
                <ContainerIcon iconId={activeIconId} className="w-3.5 h-3.5 text-emerald-400 ml-1 shrink-0" />
                <select
                  value={activeIconId || ''}
                  onChange={(e) => onIconChange(cardId, e.target.value)}
                  className="bg-transparent text-[10px] font-semibold text-[#F4F4F5] px-1 py-0.5 outline-none cursor-pointer"
                >
                  <option value="" className="bg-[#18181B] text-zinc-300">Default Icon</option>
                  <option value="app_icon" className="bg-[#18181B] text-emerald-400 font-bold">💎 Application Icon</option>
                  {NON_BRAND_ICON_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#18181B] text-zinc-300">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Width buttons */}
              <div className="flex items-center bg-[#1A1A1E] p-0.5 rounded-lg border border-[#27272A]">
                <span className="text-[10px] font-medium text-[#71717A] px-1.5 hidden sm:inline">W:</span>
                <button
                  type="button"
                  onClick={() => onCardSizeChange(cardId, 'small')}
                  className={clsx(
                    "px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer",
                    size === 'small'
                      ? "bg-blue-600 text-white font-semibold"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  )}
                  title="Small width (1/3)"
                >
                  1/3
                </button>
                <button
                  type="button"
                  onClick={() => onCardSizeChange(cardId, 'medium')}
                  className={clsx(
                    "px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer",
                    size === 'medium'
                      ? "bg-blue-600 text-white font-semibold"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  )}
                  title="Medium width (1/2)"
                >
                  1/2
                </button>
                <button
                  type="button"
                  onClick={() => onCardSizeChange(cardId, 'large')}
                  className={clsx(
                    "px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer",
                    size === 'large'
                      ? "bg-blue-600 text-white font-semibold"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  )}
                  title="Large width (Full)"
                >
                  Full
                </button>
              </div>

              {/* Height buttons (1, 2, 3, 4) */}
              <div className="flex items-center bg-[#1A1A1E] p-0.5 rounded-lg border border-[#27272A]">
                <span className="text-[10px] font-medium text-[#71717A] px-1.5 hidden sm:inline">H:</span>
                {([1, 2, 3, 4] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onCardHeightChange(cardId, h)}
                    className={clsx(
                      "px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer",
                      height === h
                        ? "bg-emerald-600 text-white font-semibold"
                        : "text-[#A1A1AA] hover:text-[#F4F4F5]"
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
              <div className="flex items-center gap-0.5 bg-[#1A1A1E] p-0.5 rounded-lg border border-[#27272A]">
                <button
                  type="button"
                  onClick={() => onMoveToTop(cardId)}
                  disabled={isFirst}
                  className={clsx(
                    "w-6 h-6 rounded flex items-center justify-center transition-colors",
                    isFirst
                      ? "text-[#3F3F46] cursor-not-allowed"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A] cursor-pointer"
                  )}
                  title="Jump to very first position (#1)"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveCard(cardId, 'up')}
                  disabled={isFirst}
                  className={clsx(
                    "w-6 h-6 rounded flex items-center justify-center transition-colors",
                    isFirst
                      ? "text-[#3F3F46] cursor-not-allowed"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A] cursor-pointer"
                  )}
                  title="Move card left / earlier in layout"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveCard(cardId, 'down')}
                  disabled={isLast}
                  className={clsx(
                    "w-6 h-6 rounded flex items-center justify-center transition-colors",
                    isLast
                      ? "text-[#3F3F46] cursor-not-allowed"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A] cursor-pointer"
                  )}
                  title="Move card right / later in layout"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveToBottom(cardId)}
                  disabled={isLast}
                  className={clsx(
                    "w-6 h-6 rounded flex items-center justify-center transition-colors",
                    isLast
                      ? "text-[#3F3F46] cursor-not-allowed"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A] cursor-pointer"
                  )}
                  title={`Jump to very last position (#${totalVisibleCards})`}
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Hide button */}
              <button
                type="button"
                onClick={() => onHideCard(cardId)}
                className="p-1 rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-[10px] transition-colors cursor-pointer"
                title="Hide card from dashboard"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Custom Title/Icon Bar when not in edit mode */}
        {!isEditMode && (hasCustomTitle || hasCustomIcon) && (
          <div className="px-3.5 py-1.5 bg-[#161619] border-b border-[#27272A] flex items-center justify-between z-10 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ContainerIcon iconId={activeIconId} className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-[#F4F4F5] truncate">
                {activeTitle}
              </span>
            </div>
            {activeIconId === 'app_icon' ? (
              <span className="text-[10px] text-emerald-400/90 font-medium shrink-0 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                <BrandIcon showContainer={false} className="w-2.5 h-2.5 text-emerald-400" />
                App Icon
              </span>
            ) : hasCustomTitle ? (
              <span className="text-[10px] text-blue-400/80 font-medium shrink-0 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                Custom Title
              </span>
            ) : null}
          </div>
        )}

        {/* Card Content clipped without creating nested vertical scrollbars (Zero Nested Scrolling Rule) */}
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
      </div>
    );
  }
);

export const TabCardRenderer = React.memo(function TabCardRenderer({
  activeTab,
  layoutConfig,
  onChangeLayout,
  cardProps,
  pageVariants,
  isEditMode,
}: TabCardRendererProps) {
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

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    const handleResize = () => {
      const next = window.innerWidth < 768;
      setIsMobile((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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

  const { THEME } = cardProps;
  const themeMode: 'dark' | 'light' = (THEME as any)?.mode === 'light' ? 'light' : 'dark';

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
    [onChangeLayout]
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
          for (const tabKey of Object.keys(updatedConfig)) {
            updatedConfig[tabKey] = {
              ...updatedConfig[tabKey],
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

  return (
    <motion.div
      key={activeTab}
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-4 sm:space-y-6"
    >
      {/* Tab Title (if applicable) */}
      {activeTab === 'networth' && <h2 className="text-xl font-semibold mb-2">Net Worth Breakdown</h2>}
      {activeTab === 'spending' && <h2 className="text-xl font-semibold mb-2">Spending Analysis</h2>}

      {/* Empty State when all cards hidden */}
      {visibleCards.length === 0 ? (
        <div className={clsx("p-12 text-center rounded-2xl border border-dashed flex flex-col items-center justify-center gap-3", THEME.card, THEME.border)}>
          <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-400">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-medium text-base text-zinc-200">All cards in this tab are currently hidden</h4>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm">
              Click the button below to restore cards to your dashboard.
            </p>
          </div>
          <button
            onClick={handleRestoreAll}
            className="mt-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-black transition-colors cursor-pointer"
          >
            Restore All Cards
          </button>
        </div>
      ) : (
        <>
          {/* Layout & Icon Customization Banner when Edit Mode is active */}
          {isEditMode && (
            <div className="p-3.5 bg-[#141418] border border-blue-500/30 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-300 shadow-md mb-4 select-none">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0 text-blue-400">
                  <Settings className="w-4 h-4 animate-spin-slow" />
                </div>
                <div>
                  <div className="font-semibold text-zinc-100 flex items-center gap-2">
                    <span>Card & Container Customization</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      {activeTab} tab
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Reorder, resize, rename titles, choose density, or select container icons for individual cards.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Density Segmented Control */}
                <div className="flex items-center gap-1 bg-[#18181B] p-1 rounded-xl border border-[#27272A] shrink-0">
                  <span className="text-[10px] font-semibold text-zinc-400 px-1.5 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-blue-400" />
                    <span className="hidden sm:inline">Density:</span>
                  </span>
                  <div className="inline-flex items-center p-0.5 bg-[#121214] rounded-lg border border-[#27272A]">
                    {(['compact', 'comfortable', 'spacious'] as const).map((densityOption) => {
                      const isSelected = activeDensity === densityOption;
                      return (
                        <button
                          key={densityOption}
                          type="button"
                          onClick={() => handleDensityChange(densityOption)}
                          className={clsx(
                            "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors capitalize cursor-pointer",
                            isSelected
                              ? "bg-blue-600 text-white font-semibold shadow-sm"
                              : "text-zinc-400 hover:text-white"
                          )}
                          title={`Set ${densityOption} density for ${activeTab} tab`}
                        >
                          {densityOption}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDensityChange(activeDensity, true)}
                    className="px-2 py-1 text-[10px] text-zinc-400 hover:text-blue-300 hover:bg-[#27272A] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    title="Apply current density to all dashboard tabs"
                  >
                    All Tabs
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSetAllIconsToApp}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer shadow-sm active:scale-95"
                  title="Set all card container icons in this tab to match the Application Icon (Brand Emblem)"
                >
                  <BrandIcon showContainer={false} className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Match All Containers to Application Icon</span>
                </button>
              </div>
            </div>
          )}

          {/* Active Dragging Reorder Banner */}
          {isEditMode && (draggedIndex !== null || (touchDragState && touchDragState.active)) && (
            <div className="mb-3.5 p-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600/20 via-indigo-600/20 to-blue-600/20 border border-blue-500/40 text-blue-200 text-xs flex items-center justify-between shadow-lg shadow-blue-500/10 animate-pulse">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
                  <Move className="w-3.5 h-3.5 text-blue-300" />
                </div>
                <div>
                  <span className="font-semibold text-white">
                    Reordering: {(() => {
                      const activeIdx = draggedIndex ?? touchDragState?.fromIndex ?? 0;
                      const activeCardId = visibleCards[activeIdx];
                      if (!activeCardId) return 'Card';
                      return currentTabConfig.customTitles?.[activeCardId] || tabDefsById.get(activeCardId)?.title || 'Card';
                    })()}
                  </span>
                  <span className="text-zinc-400 text-[11px] block sm:inline sm:ml-2">
                    Drag over any card's top or bottom half to place before or after it
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-mono font-bold bg-blue-500/30 px-2.5 py-1 rounded-full text-blue-200 border border-blue-400/40 shrink-0">
                {dropPosition === 'before' ? '↓ Drop Before' : '↑ Drop After'} Target
              </span>
            </div>
          )}

          {/* Bento Grid with Direct Drag & Drop and Sizing (no layout-property CSS transitions that thrash ResizeObserver) */}
          <div
            className={clsx(
              "grid grid-cols-12 items-stretch",
              activeDensity === 'compact'
                ? "gap-2.5 sm:gap-4"
                : activeDensity === 'spacious'
                ? "gap-4 sm:gap-7"
                : "gap-3.5 sm:gap-6",
              "grid-flow-dense",
              isMobile
                ? "auto-rows-auto"
                : isEditMode
                ? activeDensity === 'compact'
                  ? "auto-rows-[140px]"
                  : activeDensity === 'spacious'
                  ? "auto-rows-[178px]"
                  : "auto-rows-[159px]"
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
              const customTitle = currentTabConfig.customTitles?.[cardId];
              const activeTitle = customTitle ?? cardDef?.title ?? cardId;
              const hasCustomTitle = Boolean(customTitle?.trim());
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
                  themeMode={themeMode}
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
                  onDragStart={handleDragStart}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onDragEnd={handleDragEnd}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onMoveCardToPosition={handleMoveCardToPosition}
                  onMoveToTop={handleMoveToTop}
                  onMoveCard={handleMoveCard}
                  onMoveToBottom={handleMoveToBottom}
                  onTitleChange={handleTitleChange}
                  onResetTitle={handleResetTitle}
                  onIconChange={handleIconChange}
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
        <div className="mt-10 pt-6 border-t border-dashed border-zinc-800 space-y-4 select-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center text-zinc-400">
                <EyeOff className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                  <span>Hidden Cards ({hiddenCards.length})</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-400 font-normal">
                    {activeTab} tab
                  </span>
                </h3>
                <p className="text-xs text-zinc-400">
                  These cards are hidden from your active dashboard. Click "+ Add to Dashboard" on any card below to restore it.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRestoreAll}
              className="px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shadow-sm"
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
                  className="group relative rounded-xl border border-dashed border-zinc-700/80 bg-[#121215]/80 hover:border-emerald-500/60 hover:bg-[#16161b] transition-colors duration-150 flex flex-col justify-between p-3.5 gap-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="w-7 h-7 rounded-lg bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center shrink-0 mt-0.5">
                        <ContainerIcon iconId={activeIconId} className="w-3.5 h-3.5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-zinc-200 truncate">{activeTitle}</span>
                          {cardDef?.category && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 font-normal shrink-0">
                              {cardDef.category}
                            </span>
                          )}
                        </div>
                        {cardDef?.description && (
                          <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                            {cardDef.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-zinc-800">
                    <span className="text-[10px] font-mono text-zinc-500">
                      Size: {SIZE_BADGE_LABELS[size]} · H{height}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRestoreCard(cardId)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-black border border-emerald-500/30 hover:border-emerald-500 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer shadow-sm shrink-0"
                      title="Add this card back to your active dashboard"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add to Dashboard</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Touch Drag Pill for Mobile & Tablet Touch Reordering */}
      {touchDragState && touchDragState.active && (
        <div
          style={{
            left: `${touchDragState.currentX}px`,
            top: `${touchDragState.currentY - 60}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="fixed z-[9999] pointer-events-none px-3.5 py-2 bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-2xl flex items-center gap-2 border border-blue-400 ring-4 ring-blue-500/25"
        >
          <GripVertical className="w-3.5 h-3.5 animate-pulse" />
          <span className="truncate max-w-[200px]">Moving: {touchDragState.title}</span>
        </div>
      )}
    </motion.div>
  );
});
