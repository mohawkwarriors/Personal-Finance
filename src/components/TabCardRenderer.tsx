import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GripVertical, EyeOff, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw,
  Check, LayoutGrid, Eye, Plus, Settings, Pencil
} from 'lucide-react';
import clsx from 'clsx';
import { renderCardComponent, CardRenderProps } from './CardRegistry';
import {
  CardId,
  CardSize,
  CardHeight,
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

  // Direct Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    const order = [...mergedOrder];
    // Map visible indices to order indices
    const draggedCardId = visibleCards[draggedIndex];
    const targetCardId = visibleCards[targetIndex];

    const fromPos = order.indexOf(draggedCardId);
    const toPos = order.indexOf(targetCardId);

    if (fromPos === -1 || toPos === -1) return;

    const [movedItem] = order.splice(fromPos, 1);
    order.splice(toPos, 0, movedItem);

    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        cardOrder: order,
      },
    };
    onChangeLayout(updatedConfig);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Nudge card up or down
  const handleMoveCard = (cardId: CardId, direction: 'up' | 'down') => {
    const order = [...mergedOrder];
    const currentIndex = order.indexOf(cardId);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= order.length) return;

    const temp = order[currentIndex];
    order[currentIndex] = order[targetIndex];
    order[targetIndex] = temp;

    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        cardOrder: order,
      },
    };
    onChangeLayout(updatedConfig);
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

  // Toggle grid flow density ('dense' vs 'standard')
  const handleToggleDensity = () => {
    const currentDensity = currentTabConfig.layoutDensity || 'dense';
    const newDensity = currentDensity === 'dense' ? 'standard' : 'dense';
    const updatedConfig: LayoutConfig = {
      ...layoutConfig,
      [activeTab]: {
        ...currentTabConfig,
        layoutDensity: newDensity,
      },
    };
    onChangeLayout(updatedConfig);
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

      {/* Floating Customize Banner when Settings is toggled ON */}
      <AnimatePresence>
        {isEditMode && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-2xl bg-[#141417] border border-blue-500/40 shadow-xl shadow-blue-500/10 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <Settings className="w-4 h-4 animate-[spin_8s_linear_infinite]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-bold tracking-wider text-blue-400">
                    Settings: Layout & Card Customization ON
                  </span>
                  <span className="text-[11px] text-[#71717A]">•</span>
                  <span className="text-xs text-[#A1A1AA]">
                    Rename any card title • Drag to reorder • Adjust Width (1/3, 1/2, Full) & Height (1–4)
                  </span>
                </div>
                <p className="text-xs text-[#71717A] mt-0.5">
                  Type directly in any card header to rename it. All names, sizes, and layout changes save automatically.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {hiddenCards.length > 0 && (
                <button
                  type="button"
                  onClick={handleRestoreAll}
                  className="px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-xs font-medium transition-all flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Restore Hidden ({hiddenCards.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleDensity}
                className={clsx(
                  "px-3 py-1.5 rounded-xl border text-xs font-medium transition-all flex items-center gap-1.5 shadow-sm",
                  (currentTabConfig.layoutDensity || 'dense') === 'dense'
                    ? "border-purple-500/40 bg-purple-500/15 text-purple-300 hover:bg-purple-500/25"
                    : "border-[#3F3F46] bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
                title="Toggle Bento Side-by-Side Stacking vs Sequential Row Flow"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Flow: {(currentTabConfig.layoutDensity || 'dense') === 'dense' ? 'Dense Bento (Side-by-Side)' : 'Sequential Rows'}</span>
              </button>

              <button
                type="button"
                onClick={handleResetTab}
                className="px-3 py-1.5 rounded-xl border border-[#27272A] bg-[#18181B] hover:bg-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] text-xs font-medium transition-all flex items-center gap-1.5"
                title="Reset this tab to default order and sizes"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEditMode(false)}
                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md shadow-blue-500/20 transition-all flex items-center gap-1.5"
                title="Turn off settings and lock your layout"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Lock Layout (Done)</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden Cards Tray in Edit Mode (if any are hidden) */}
      {isEditMode && hiddenCards.length > 0 && (
        <div className="p-4 rounded-xl border border-dashed border-amber-500/30 bg-[#121214] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-amber-400 font-semibold flex items-center gap-1.5">
              <EyeOff className="w-3.5 h-3.5 text-amber-400" />
              <span>Available Cards ({hiddenCards.length} hidden)</span>
            </span>
            <span className="text-[11px] text-[#71717A]">Click "+" on any card to add it to your dashboard</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hiddenCards.map((cardId) => {
              const def = tabDefs.find((d) => d.id === cardId);
              return (
                <button
                  key={cardId}
                  type="button"
                  onClick={() => handleRestoreCard(cardId)}
                  className="px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-medium transition-all flex items-center gap-2 shadow-sm"
                  title={def?.description || "Click to add this card to the dashboard"}
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-semibold">{def?.title || cardId}</span>
                  {def?.category && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-200 font-normal">
                      {def.category}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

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
            className="mt-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-black transition-colors"
          >
            Restore All Cards
          </button>
        </div>
      ) : (
         /* Bento Grid with Direct Drag & Drop and Sizing */
        <div
          className={clsx(
            "grid grid-cols-12 gap-3.5 sm:gap-6 items-stretch",
            (currentTabConfig.layoutDensity || 'dense') === 'dense' && "grid-flow-dense",
            isMobile ? "auto-rows-auto" : (isEditMode ? "auto-rows-[159px]" : "auto-rows-[115px]")
          )}
        >
          {visibleCards.map((cardId, index) => {
            const size = getCardSize(currentTabConfig, cardId);
            const height = getCardHeight(currentTabConfig, cardId);
            const heightPx = getCardHeightPx(height);
            const colSpan = getCardColSpanClass(size);
            const isDragging = isEditMode && draggedIndex === index;
            const isDragOver = isEditMode && dragOverIndex === index && draggedIndex !== index;
            const cardDef = tabDefs.find((d) => d.id === cardId);
            const isFirst = index === 0;
            const isLast = index === visibleCards.length - 1;

            const activeTitle = currentTabConfig.customTitles?.[cardId] ?? cardDef?.title ?? cardId;
            const hasCustomTitle = Boolean(currentTabConfig.customTitles?.[cardId]?.trim());
            const rendered = renderCardComponent(cardId, {
              ...cardProps,
              isMobile,
              customTitles: currentTabConfig.customTitles || {},
            }, height, size);
            if (!rendered) return null;

            // In Mobile, scale base heights to be 10% taller for improved breathing room
            let baseHeightPx = heightPx;
            if (isMobile) {
              if (height === 1) baseHeightPx = 136; // 124 * 1.10 = 136.4
              else if (height === 2) baseHeightPx = 266; // 242 * 1.10 = 266.2
              else if (height === 3) baseHeightPx = 411; // 374 * 1.10 = 411.4
              else if (height === 4) baseHeightPx = 545; // 495 * 1.10 = 544.5
            }

            // In Edit Mode, allocate exact extra height for the control header. If renamed, allocate header room so content isn't squeezed.
            const effectiveHeightPx = isEditMode
              ? baseHeightPx + (isMobile ? 48 : 44)
              : (hasCustomTitle ? baseHeightPx + (isMobile ? 22 : 28) : baseHeightPx);

            return (
              <motion.div
                key={cardId}
                layout
                transition={{ duration: 0.2 }}
                draggable={isEditMode}
                onDragStart={isEditMode ? (e) => handleDragStart(e, index) : undefined}
                onDragOver={isEditMode ? (e) => handleDragOver(e, index) : undefined}
                onDrop={isEditMode ? (e) => handleDrop(e, index) : undefined}
                onDragEnd={isEditMode ? handleDragEnd : undefined}
                className={clsx(
                  colSpan,
                  "group relative rounded-xl sm:rounded-2xl border transition-all duration-200 flex flex-col overflow-hidden",
                  isEditMode
                    ? "border-blue-500/40 bg-[#141417] shadow-lg shadow-blue-500/5 select-none"
                    : "border-[#27272A] bg-[#141417] hover:border-[#3F3F46] shadow-sm",
                  isDragging && "opacity-40 scale-[0.98] ring-2 ring-blue-500 shadow-2xl z-20",
                  isDragOver && "ring-2 ring-blue-500 bg-blue-500/10 shadow-lg shadow-blue-500/20 z-10"
                )}
                style={{
                  gridRow: isMobile ? 'auto' : `span ${height} / span ${height}`,
                  height: isMobile ? 'auto' : `${effectiveHeightPx}px`,
                  minHeight: `${effectiveHeightPx}px`,
                }}
              >
                {/* Drop Indicator Bar */}
                {isDragOver && (
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-blue-500 z-30 shadow-md shadow-blue-500/50 animate-pulse" />
                )}

                {/* Edit Mode Control Header Bar: Only shown when Settings is toggled ON */}
                {isEditMode && (
                  <div className="p-2 sm:p-2.5 px-3 border-b border-[#27272A] bg-[#121214] flex flex-wrap items-center justify-between gap-2 flex-shrink-0 z-20">
                    {/* Left: Drag Handle, Number, Rename Title Input with Auto-Save */}
                    <div className="flex items-center gap-2 min-w-0 flex-1 max-w-[280px] sm:max-w-[340px]">
                      <div
                        className="cursor-grab active:cursor-grabbing p-1 rounded-md text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#27272A] transition-colors shrink-0"
                        title="Click and drag to reorder"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>
                      <div className="w-5 h-5 rounded-md bg-[#27272A] text-[#A1A1AA] text-[10px] font-mono font-semibold flex items-center justify-center shrink-0">
                        #{index + 1}
                      </div>
                      <div className="relative flex items-center w-full min-w-0">
                        <input
                          type="text"
                          value={activeTitle}
                          onChange={(e) => handleTitleChange(cardId, e.target.value)}
                          placeholder="Rename card title..."
                          title="Rename card title (auto-saved)"
                          className="w-full text-xs font-semibold text-[#F4F4F5] bg-[#18181B] hover:bg-[#27272A] focus:bg-[#0A0A0C] border border-[#3F3F46] focus:border-blue-400 rounded-md pl-6 pr-6 py-0.5 transition-colors outline-none"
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
                                ? "Height 1 (Matches Net Worth card ~115px)"
                                : `Height ${h} (${getCardHeightPx(h)}px)`
                            }
                          >
                            {h}
                          </button>
                        ))}
                      </div>

                      {/* Move Nudgers */}
                      <div className="flex items-center gap-0.5 bg-[#1A1A1E] p-0.5 rounded-lg border border-[#27272A]">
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

                {/* Custom Title Bar when not in edit mode */}
                {!isEditMode && hasCustomTitle && (
                  <div className="px-3.5 py-1.5 bg-[#161619] border-b border-[#27272A] flex items-center justify-between z-10 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                      <span className="text-xs font-semibold text-[#F4F4F5] truncate">
                        {currentTabConfig.customTitles![cardId]}
                      </span>
                    </div>
                    <span className="text-[10px] text-blue-400/80 font-medium shrink-0 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                      Custom Name
                    </span>
                  </div>
                )}

                {/* Card Content with Smooth Scrolling if Content Exceeds Height */}
                <div className="w-full flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col">
                  {rendered}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
