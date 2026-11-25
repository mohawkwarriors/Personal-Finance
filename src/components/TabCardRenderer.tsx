import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GripVertical, EyeOff, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw,
  Check, LayoutGrid, Eye, Plus, Settings, Pencil, Layers, ChevronsLeft, ChevronsRight, Move
} from 'lucide-react';
import clsx from 'clsx';
import { ContainerIcon, CONTAINER_ICON_OPTIONS } from './ContainerIcon';
import { BrandIcon } from './BrandIcon';
import { renderCardComponent, CardRenderProps } from './CardRegistry';
import { ErrorBoundary } from './ErrorBoundary';
import {
  CardId,
  CardSize,
  CardHeight,
  DisplayDensity,
  normalizeDensity,
  LayoutConfig,
  DEFAULT_LAYOUT,
  TAB_CARD_DEFINITIONS,
  getCardDefinitionsWithDynamicAccounts,
  getCardSize,
  getCardHeight,
  getCardHeightPx,
  getCardColSpanClass,
} from '../layoutConfig';

interface TabCardRendererProps {
  activeTab: 'overview' | 'networth' | 'cash' | 'investments' | 'retirement' | 'spending' | 'income' | 'rentals' | 'zakat';
  layoutConfig: LayoutConfig;
  onChangeLayout: (newConfig: LayoutConfig) => void;
  cardProps: CardRenderProps;
  pageVariants: any;
  isEditMode: boolean;
  setIsEditMode: (val: boolean) => void;
}

export function TabCardRenderer({
  activeTab,
  layoutConfig,
  onChangeLayout,
  cardProps,
  pageVariants,
  isEditMode,
  setIsEditMode,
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

  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const currentTabConfig = layoutConfig[activeTab] || DEFAULT_LAYOUT[activeTab] || DEFAULT_LAYOUT.overview;
  const activeDensity: DisplayDensity = normalizeDensity(currentTabConfig.layoutDensity);
  const tabDefs = getCardDefinitionsWithDynamicAccounts(
    activeTab,
    cardProps.accounts || [],
    (cardProps as any).classifications || {}
  );

  // Ensure any newly added dynamic account cards or newly created default cards are integrated into cardOrder
  const allCardIds = tabDefs.map((d) => d.id);
  const existingOrder = currentTabConfig.cardOrder || [];
  const existingHidden = new Set(currentTabConfig.hiddenCards || []);

  const mergedOrder = [...existingOrder];
  for (const id of allCardIds) {
    if (!mergedOrder.includes(id) && !existingHidden.has(id)) {
      // If it's a dynamic account card, insert it prominently
      if (id.startsWith('acc_')) {
        mergedOrder.unshift(id);
      } else {
        mergedOrder.push(id);
      }
    }
  }

  const validCardIdsSet = new Set(allCardIds);
  const visibleCards = mergedOrder.filter(
    (id) => !existingHidden.has(id) && validCardIdsSet.has(id)
  );
  const hiddenCards = (currentTabConfig.hiddenCards || []).filter((id) => validCardIdsSet.has(id));
  const { THEME } = cardProps;

  // Unified reordering core logic with before/after positioning support
  const performReorder = (fromIndex: number, toIndex: number, position: 'before' | 'after' = 'before') => {
    if (fromIndex === toIndex) return;

    const order = [...mergedOrder];
    const draggedCardId = visibleCards[fromIndex];
    const targetCardId = visibleCards[toIndex];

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

    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        cardOrder: order,
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Direct HTML5 Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, index: number, cardTitle: string) => {
    const target = e.target as HTMLElement;
    // Prevent accidental drag when interacting with form controls or buttons
    if (target.closest('input, select, button, textarea, [role="button"], .no-drag')) {
      e.preventDefault();
      return;
    }

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
    setDraggedIndex(index);
    setDropPosition('before');

    // Create a compact sleek drag ghost image so huge card doesn't block the screen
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
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const relX = e.clientX - rect.left;
    const isAfter = (relY > rect.height * 0.5) || (relX > rect.width * 0.5 && relY > rect.height * 0.25);
    const position: 'before' | 'after' = isAfter ? 'after' : 'before';

    if (dragOverIndex !== index || dropPosition !== position) {
      setDragOverIndex(index);
      setDropPosition(position);
    }
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex !== null && (draggedIndex !== targetIndex || dropPosition === 'after')) {
      performReorder(draggedIndex, targetIndex, dropPosition);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Touch drag handlers for mobile & tablet screens
  const handleTouchStart = (e: React.TouchEvent, index: number, cardTitle: string) => {
    if (!isEditMode) return;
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
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchDragState || !touchDragState.active) return;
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
        if (dragOverIndex !== targetIdx || dropPosition !== (isAfter ? 'after' : 'before')) {
          setDragOverIndex(targetIdx);
          setDropPosition(isAfter ? 'after' : 'before');
        }
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchDragState && dragOverIndex !== null && (dragOverIndex !== touchDragState.fromIndex || dropPosition === 'after')) {
      performReorder(touchDragState.fromIndex, dragOverIndex, dropPosition);
    }
    setTouchDragState(null);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Nudge card left or right
  const handleMoveCard = (cardId: CardId, direction: 'up' | 'down') => {
    const currentIndex = visibleCards.indexOf(cardId);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= visibleCards.length) return;

    performReorder(currentIndex, targetIndex, direction === 'up' ? 'before' : 'after');
  };

  // Direct position jump
  const handleMoveCardToPosition = (cardId: CardId, targetIndex: number) => {
    const currentIndex = visibleCards.indexOf(cardId);
    if (currentIndex === -1 || currentIndex === targetIndex) return;
    performReorder(currentIndex, targetIndex, currentIndex < targetIndex ? 'after' : 'before');
  };

  // Jump to First position
  const handleMoveToTop = (cardId: CardId) => {
    const currentIndex = visibleCards.indexOf(cardId);
    if (currentIndex <= 0) return;
    performReorder(currentIndex, 0, 'before');
  };

  // Jump to Last position
  const handleMoveToBottom = (cardId: CardId) => {
    const currentIndex = visibleCards.indexOf(cardId);
    if (currentIndex === -1 || currentIndex === visibleCards.length - 1) return;
    performReorder(currentIndex, visibleCards.length - 1, 'after');
  };

  // Size change (Width: small, medium, large)
  const handleCardSizeChange = (cardId: CardId, newSize: CardSize) => {
    const currentSizes = currentTabConfig.cardSizes || {};
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        cardSizes: {
          ...currentSizes,
          [cardId]: newSize,
        },
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Height change (1, 2, 3, 4)
  const handleCardHeightChange = (cardId: CardId, newHeight: CardHeight) => {
    const currentHeights = currentTabConfig.cardHeights || {};
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        cardHeights: {
          ...currentHeights,
          [cardId]: newHeight,
        },
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Title rename change
  const handleTitleChange = (cardId: CardId, newTitle: string) => {
    const currentTitles = currentTabConfig.customTitles || {};
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        customTitles: {
          ...currentTitles,
          [cardId]: newTitle,
        },
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Icon change
  const handleIconChange = (cardId: CardId, newIcon: string) => {
    const currentIcons = currentTabConfig.customIcons || {};
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        customIcons: {
          ...currentIcons,
          [cardId]: newIcon,
        },
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Set all card container icons in active tab to Application Icon ('app_icon')
  const handleSetAllIconsToApp = () => {
    const currentIcons = { ...(currentTabConfig.customIcons || {}) };
    for (const cardId of visibleCards) {
      currentIcons[cardId] = 'app_icon';
    }
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        customIcons: currentIcons,
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Hide card
  const handleHideCard = (cardId: CardId) => {
    if (visibleCards.length <= 1) return; // Prevent blank screen
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        hiddenCards: [...currentTabConfig.hiddenCards, cardId],
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Restore single hidden card
  const handleRestoreCard = (cardId: CardId) => {
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        hiddenCards: currentTabConfig.hiddenCards.filter((id) => id !== cardId),
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Restore all hidden cards in tab
  const handleRestoreAll = () => {
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        hiddenCards: [],
      },
    };
    onChangeLayout(updatedConfig);
  };

  // Set display density ('compact' | 'comfortable' | 'spacious')
  const handleDensityChange = (newDensity: DisplayDensity, applyToAll: boolean = false) => {
    if (applyToAll) {
      const updatedConfig: LayoutConfig = { ...layoutConfig };
      for (const tabKey of Object.keys(updatedConfig)) {
        updatedConfig[tabKey] = {
          ...updatedConfig[tabKey],
          layoutDensity: newDensity,
        };
      }
      onChangeLayout(updatedConfig);
    } else {
      const updatedConfig: LayoutConfig = {
        ...layoutConfig,
        [activeTab]: {
          ...currentTabConfig,
          layoutDensity: newDensity,
        },
      };
      onChangeLayout(updatedConfig);
    }
  };

  // Reset tab to default layout
  const handleResetTab = () => {
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: { ...DEFAULT_LAYOUT[activeTab] },
    };
    onChangeLayout(updatedConfig);
  };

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
                            "px-2.5 py-1 rounded-md text-[11px] font-medium transition-all capitalize cursor-pointer",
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
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95"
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
                    Reordering: {visibleCards[draggedIndex ?? touchDragState?.fromIndex ?? 0] ? (currentTabConfig.customTitles?.[visibleCards[draggedIndex ?? touchDragState?.fromIndex ?? 0]] || tabDefs.find(d => d.id === visibleCards[draggedIndex ?? touchDragState?.fromIndex ?? 0])?.title || 'Card') : 'Card'}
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

          {/* Bento Grid with Direct Drag & Drop and Sizing */}
          <div
            className={clsx(
              "grid grid-cols-12 items-stretch transition-all duration-200",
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
            const heightPx = getCardHeightPx(height, activeDensity);
            const colSpan = getCardColSpanClass(size);
            const isDragging = isEditMode && draggedIndex === index;
            const isDragOver = isEditMode && dragOverIndex === index && draggedIndex !== index;
            const cardDef = tabDefs.find((d) => d.id === cardId);
            const isFirst = index === 0;
            const isLast = index === visibleCards.length - 1;

            const activeTitle = currentTabConfig.customTitles?.[cardId] ?? cardDef?.title ?? cardId;
            const hasCustomTitle = Boolean(currentTabConfig.customTitles?.[cardId]?.trim());
            const activeIconId = currentTabConfig.customIcons?.[cardId];
            const hasCustomIcon = Boolean(activeIconId);

            const rendered = renderCardComponent(cardId, {
              ...cardProps,
              isEditMode,
              isMobile,
              layoutDensity: activeDensity,
              customTitles: currentTabConfig.customTitles || {},
              customIcons: currentTabConfig.customIcons || {},
            }, height, size);
            if (!rendered) return null;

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
              <motion.div
                key={cardId}
                layout={isEditMode}
                transition={{ duration: 0.2 }}
                data-card-index={index}
                draggable={isEditMode}
                onDragStart={isEditMode ? ((e: any) => handleDragStart(e, index, activeTitle)) : undefined}
                onDragOver={isEditMode ? ((e: any) => handleDragOver(e, index)) : undefined}
                onDrop={isEditMode ? ((e: any) => handleDrop(e, index)) : undefined}
                onDragEnd={isEditMode ? (() => handleDragEnd()) : undefined}
                className={clsx(
                  colSpan,
                  "bento-card group relative rounded-2xl border transition-all duration-200 flex flex-col overflow-hidden",
                  isEditMode
                    ? (THEME as any)?.mode === 'light'
                      ? "border-blue-400/80 bg-white shadow-sm select-none ring-2 ring-blue-500/15"
                      : "border-blue-500/40 bg-[#111113] shadow-md select-none ring-1 ring-blue-500/25"
                    : (THEME as any)?.mode === 'light'
                    ? "border-black/[0.06] bg-white hover:border-black/[0.11] shadow-[0_1px_3px_rgba(0,0,0,0.03),0_4px_12px_rgba(0,0,0,0.02)]"
                    : "border-white/[0.07] bg-[#111113] hover:border-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.4)]",
                  isDragging && "opacity-25 scale-[0.98] ring-2 ring-dashed ring-blue-500 shadow-inner z-10",
                  isDragOver && "ring-2 ring-blue-500 bg-blue-500/[0.05] shadow-2xl shadow-blue-500/25 scale-[1.008] z-20"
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
                        onDragStart={isEditMode ? ((e: any) => handleDragStart(e, index, activeTitle)) : undefined}
                        onTouchStart={(e) => handleTouchStart(e, index, activeTitle)}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        className="cursor-grab active:cursor-grabbing p-1.5 rounded-lg text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 hover:border-blue-500/50 transition-all shrink-0 active:scale-95 touch-none"
                        title="Click & drag or touch & drag to reorder"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>

                      {/* Position Jump Dropdown */}
                      <div className="relative flex items-center shrink-0" title={`Current position #${index + 1}. Click to jump to any position.`}>
                        <select
                          value={index}
                          onChange={(e) => handleMoveCardToPosition(cardId, Number(e.target.value))}
                          className="appearance-none bg-[#27272A] hover:bg-[#3F3F46] focus:bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5] text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border border-[#3F3F46] cursor-pointer transition-colors outline-none text-center"
                        >
                          {visibleCards.map((_, pIdx) => (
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
                          onChange={(e) => handleTitleChange(cardId, e.target.value)}
                          placeholder="Rename card title..."
                          title="Rename card title (auto-saved)"
                          className="no-drag w-full text-xs font-semibold text-[#F4F4F5] bg-[#18181B] hover:bg-[#27272A] focus:bg-[#0A0A0C] border border-[#3F3F46] focus:border-blue-400 rounded-md pl-6 pr-6 py-0.5 transition-colors outline-none"
                        />
                        <Pencil className="w-3 h-3 text-[#A1A1AA] absolute left-2 pointer-events-none" />
                        {hasCustomTitle && (
                          <button
                            type="button"
                            onClick={() => {
                              const currentTitles = { ...(currentTabConfig.customTitles || {}) };
                              delete currentTitles[cardId];
                              onChangeLayout({
                                ...layoutConfig,
                                [activeTab]: {
                                  ...currentTabConfig,
                                  customTitles: currentTitles,
                                },
                              });
                            }}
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
                        <ContainerIcon iconId={currentTabConfig.customIcons?.[cardId]} className="w-3.5 h-3.5 text-emerald-400 ml-1 shrink-0" />
                        <select
                          value={currentTabConfig.customIcons?.[cardId] || ''}
                          onChange={(e) => handleIconChange(cardId, e.target.value)}
                          className="bg-transparent text-[10px] font-semibold text-[#F4F4F5] px-1 py-0.5 outline-none cursor-pointer"
                        >
                          <option value="" className="bg-[#18181B] text-zinc-300">Default Icon</option>
                          <option value="app_icon" className="bg-[#18181B] text-emerald-400 font-bold">💎 Application Icon</option>
                          {CONTAINER_ICON_OPTIONS.filter(o => !o.isBrand).map(opt => (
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
                          onClick={() => handleCardSizeChange(cardId, 'small')}
                          className={clsx(
                            "px-1.5 py-0.5 rounded text-[10px] font-medium transition-all",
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
                          onClick={() => handleCardSizeChange(cardId, 'medium')}
                          className={clsx(
                            "px-1.5 py-0.5 rounded text-[10px] font-medium transition-all",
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
                          onClick={() => handleCardSizeChange(cardId, 'large')}
                          className={clsx(
                            "px-1.5 py-0.5 rounded text-[10px] font-medium transition-all",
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
                            onClick={() => handleCardHeightChange(cardId, h)}
                            className={clsx(
                              "px-1.5 py-0.5 rounded text-[10px] font-medium transition-all",
                              height === h
                                ? "bg-emerald-600 text-white font-semibold"
                                : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                            )}
                            title={
                              h === 1
                                ? `Height 1 (~${getCardHeightPx(1, activeDensity)}px)`
                                : `Height ${h} (${getCardHeightPx(h, activeDensity)}px)`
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
                          onClick={() => handleMoveToTop(cardId)}
                          disabled={isFirst}
                          className={clsx(
                            "w-6 h-6 rounded flex items-center justify-center transition-all",
                            isFirst
                              ? "text-[#3F3F46] cursor-not-allowed"
                              : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
                          )}
                          title="Jump to very first position (#1)"
                        >
                          <ChevronsLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveCard(cardId, 'up')}
                          disabled={isFirst}
                          className={clsx(
                            "w-6 h-6 rounded flex items-center justify-center transition-all",
                            isFirst
                              ? "text-[#3F3F46] cursor-not-allowed"
                              : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
                          )}
                          title="Move card left / earlier in layout"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveCard(cardId, 'down')}
                          disabled={isLast}
                          className={clsx(
                            "w-6 h-6 rounded flex items-center justify-center transition-all",
                            isLast
                              ? "text-[#3F3F46] cursor-not-allowed"
                              : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
                          )}
                          title="Move card right / later in layout"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveToBottom(cardId)}
                          disabled={isLast}
                          className={clsx(
                            "w-6 h-6 rounded flex items-center justify-center transition-all",
                            isLast
                              ? "text-[#3F3F46] cursor-not-allowed"
                              : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
                          )}
                          title={`Jump to very last position (#${visibleCards.length})`}
                        >
                          <ChevronsRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Hide button */}
                      <button
                        type="button"
                        onClick={() => handleHideCard(cardId)}
                        className="p-1 rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-[10px] transition-all"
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
                <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col [&>*]:min-h-full [&>*]:h-auto">
                  <ErrorBoundary cardId={cardId} cardTitle={activeTitle}>
                    {rendered}
                  </ErrorBoundary>
                </div>
              </motion.div>
            );
          })}
        </div>
        </>
      )}

      {/* Hidden Cards Section: Displayed at the bottom of the page when Settings (isEditMode) is ON */}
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
              className="px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shadow-sm"
              title="Restore all hidden cards to active dashboard"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Restore All ({hiddenCards.length})</span>
            </button>
          </div>

          {/* Grid of Grayed-out Hidden Cards */}
          <div
            className={clsx(
              "grid grid-cols-12 items-stretch grid-flow-dense",
              activeDensity === 'compact'
                ? "gap-2.5 sm:gap-4"
                : activeDensity === 'spacious'
                ? "gap-4 sm:gap-7"
                : "gap-3.5 sm:gap-6",
              isMobile
                ? "auto-rows-auto"
                : activeDensity === 'compact'
                ? "auto-rows-[140px]"
                : activeDensity === 'spacious'
                ? "auto-rows-[178px]"
                : "auto-rows-[159px]"
            )}
          >
            {hiddenCards.map((cardId) => {
              const size = getCardSize(currentTabConfig, cardId);
              const height = getCardHeight(currentTabConfig, cardId);
              const heightPx = getCardHeightPx(height, activeDensity);
              const colSpan = getCardColSpanClass(size);
              const cardDef = tabDefs.find((d) => d.id === cardId);
              const activeTitle = currentTabConfig.customTitles?.[cardId] ?? cardDef?.title ?? cardId;

              const rendered = renderCardComponent(cardId, {
                ...cardProps,
                isEditMode,
                isMobile,
                layoutDensity: activeDensity,
                customTitles: currentTabConfig.customTitles || {},
                customIcons: currentTabConfig.customIcons || {},
              }, height, size);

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
              const effectiveHeightPx = baseHeightPx + (isMobile ? 48 : 44);

              return (
                <div
                  key={cardId}
                  className={clsx(
                    colSpan,
                    "group relative rounded-xl sm:rounded-2xl border border-dashed border-zinc-700/80 bg-[#121215]/80 hover:border-emerald-500/60 hover:bg-[#16161b] transition-all duration-200 flex flex-col overflow-hidden shadow-sm"
                  )}
                  style={{
                    gridRow: isMobile ? 'auto' : `span ${height} / span ${height}`,
                    height: isMobile ? 'auto' : `${effectiveHeightPx}px`,
                    minHeight: `${effectiveHeightPx}px`,
                  }}
                >
                  {/* Top Header with Add/Restore Button */}
                  <div className="p-2 sm:p-2.5 px-3 border-b border-dashed border-zinc-700/70 bg-zinc-900/90 flex items-center justify-between gap-2 z-20 shrink-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-2 h-2 rounded-full bg-zinc-600 shrink-0" />
                      <span className="text-xs font-semibold text-zinc-300 truncate">{activeTitle}</span>
                      {cardDef?.category && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 font-normal hidden sm:inline shrink-0">
                          {cardDef.category}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreCard(cardId)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-black border border-emerald-500/30 hover:border-emerald-500 text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer shadow-sm shrink-0"
                      title="Add this card back to your active dashboard"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add to Dashboard</span>
                    </button>
                  </div>

                  {/* Grayed-out Card Preview */}
                  <div className="w-full flex-1 min-h-0 overflow-hidden opacity-35 group-hover:opacity-75 grayscale group-hover:grayscale-0 transition-all pointer-events-none select-none flex flex-col p-1">
                    {rendered}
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
}
