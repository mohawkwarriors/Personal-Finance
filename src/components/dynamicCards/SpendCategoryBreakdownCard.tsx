import React from 'react';
import { createPortal } from 'react-dom';
import { PieChart as PieIcon, Filter, ChevronDown, X, ExternalLink } from 'lucide-react';
import { PieChart, Pie, Cell, Sector, ResponsiveContainer } from 'recharts';
import clsx from 'clsx';
import { CurrencyDisplay } from '../CurrencyDisplay';
import {
  APP_CATEGORIES,
  getCategoryStyle,
  getCategoryPieColor,
  getCategoryEmoji,
} from '../../lib/transactionUtils';
import { CARD_DESIGN_RULES, getPieSliceCornerRadiusPx } from '../../cardDesignRules';
import { CardHeight, CardSize, DisplayDensity, getCardPadding } from '../../layoutConfig';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { CardSegmentedBar, usePieSliceInteraction } from '../cards/CardPrimitives';
import type { CardRenderProps } from '../CardRegistry';

export const SpendCategoryBreakdownCardComponent: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding?: string;
  THEME: any;
}> = ({ props, cardHeight, cardWidth, padding }) => {
  const effectivePadding = padding ?? getCardPadding(cardHeight, props.layoutDensity as DisplayDensity);
  const [isCategoryFilterOpen, setIsCategoryFilterOpen] = React.useState(false);
  const closeCategoryFilter = React.useCallback(() => setIsCategoryFilterOpen(false), []);
  const categoryFilterRef = useModalBehavior(isCategoryFilterOpen, closeCategoryFilter);
  const spendPieContainerRef = React.useRef<HTMLDivElement | null>(null);
  const {
    activeId: hoveredCategory,
    markTouch,
    handleEnter,
    handleLeave,
    handleClick,
  } = usePieSliceInteraction(spendPieContainerRef);
  const [isMobileExpanded, setIsMobileExpanded] = React.useState(false);
  const allAvailableCategories = React.useMemo(() => {
    return APP_CATEGORIES.filter((c) => c !== 'Transfers' && c !== 'Rental Property Expenses' && c !== 'Investment');
  }, []);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH4 = cardHeight === 4;
  const isWide = cardWidth === 'large';
  const isMobile = Boolean(props.isMobile ?? (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  const hoveredItem = hoveredCategory
    ? props.spendingData.find((d) => d.name === hoveredCategory)
    : null;
  const hoveredIndex = hoveredItem ? props.spendingData.indexOf(hoveredItem) : -1;
  const hoveredColor = hoveredItem ? getCategoryPieColor(hoveredItem.name, hoveredIndex) : 'var(--pf-pos)';

  const renderPieSlice = (popPx: number) => (sectorProps: any) => {
    const isSliceActive = Boolean(hoveredCategory && sectorProps?.name === hoveredCategory);
    const isDimmed = Boolean(hoveredCategory && !isSliceActive);
    const baseOuter = Number(sectorProps?.outerRadius) || 0;
    const baseInner = Number(sectorProps?.innerRadius) || 0;
    const cx = Number(sectorProps?.cx) || 0;
    const cy = Number(sectorProps?.cy) || 0;
    const scaleFactor = popPx <= 3 ? 1.04 : 1.05;
    const sliceRadius = getPieSliceCornerRadiusPx(
      baseInner,
      baseOuter,
      Number(sectorProps?.startAngle) || 0,
      Number(sectorProps?.endAngle) || 0
    );
    return (
      <Sector
        cx={sectorProps.cx}
        cy={sectorProps.cy}
        innerRadius={baseInner}
        outerRadius={baseOuter}
        startAngle={sectorProps.startAngle}
        endAngle={sectorProps.endAngle}
        fill={sectorProps.fill}
        opacity={isDimmed ? 0.35 : 1}
        cornerRadius={sliceRadius}
        stroke={isSliceActive ? 'rgba(255,255,255,0.72)' : 'none'}
        strokeWidth={isSliceActive ? 1.5 : 0}
        className="pf-donut-slice"
        style={{
          transformOrigin: `${cx}px ${cy}px`,
          transform: isSliceActive ? `scale(${scaleFactor})` : 'scale(1)',
          cursor: 'pointer',
        }}
      />
    );
  };

  const chartAriaLabel = `${props.currentMonthName || 'Monthly'} spending by category. Total spend $${Math.round(props.totalSpending).toLocaleString()} across ${props.spendingData.length} categories.`;

  return (
    <div
      ref={spendPieContainerRef}
      onTouchStartCapture={markTouch}
      key="ov_spending_category"
      className={clsx('w-full h-full flex flex-col select-text min-w-0', effectivePadding)}
    >
      <div className={clsx('flex items-start justify-between gap-x-2 gap-y-1 shrink-0 min-w-0', isH1 ? 'mb-1' : 'mb-2')}>
        <div className="min-w-0 flex-1">
          <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
              <PieIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
            </div>
            <h2 className={clsx(CARD_DESIGN_RULES.header.titleClassDefault, 'min-w-0')}>
              {props.currentMonthName} Spending by Category
            </h2>
            {props.isEditMode && (
              <div className="relative inline-block text-left">
                <button
                  onClick={() => setIsCategoryFilterOpen(!isCategoryFilterOpen)}
                  className={clsx(
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-medium border transition-all cursor-pointer',
                    isCategoryFilterOpen
                      ? 'bg-[var(--pf-accent-bg)] border-[var(--pf-tone-blue-border)] text-[var(--pf-accent-ink)]'
                      : 'bg-[var(--pf-surface-alt)]/60 hover:bg-[var(--pf-surface-alt)] border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                  )}
                  title="Select categories to display on the chart"
                >
                  <Filter className="w-3 h-3 text-[var(--pf-accent-ink)]" />
                  <span>
                    Categories ({allAvailableCategories.length - (props.spendingHiddenCategories?.length || 0)}/{allAvailableCategories.length})
                  </span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>

                {isCategoryFilterOpen && typeof document !== 'undefined' && createPortal(
                  <div
                    ref={categoryFilterRef}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
                    onClick={() => setIsCategoryFilterOpen(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Filter Chart Categories"
                  >
                    <div
                      className="w-full max-w-xs bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-2xl shadow-2xl p-4 flex flex-col gap-2 select-none"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between border-b border-[var(--pf-border)] pb-2">
                        <div className="flex items-center gap-1.5">
                          <Filter className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                          <span className="text-xs font-semibold text-[var(--pf-ink)]">Filter Chart Categories</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              (props.spendingHiddenCategories || []).forEach((c) => props.onToggleSpendingCategory?.(c));
                            }}
                            className="text-[10px] text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
                          >
                            Show All
                          </button>
                          <span className="text-[10px] text-[var(--pf-ink-muted)]">·</span>
                          <button
                            onClick={() => {
                              allAvailableCategories.forEach((c) => {
                                if (!props.spendingHiddenCategories?.includes(c)) {
                                  props.onToggleSpendingCategory?.(c);
                                }
                              });
                            }}
                            className="text-[10px] text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
                          >
                            Hide All
                          </button>
                          <button
                            onClick={() => setIsCategoryFilterOpen(false)}
                            aria-label="Close category filter"
                            className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] ml-1"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[10px] text-[var(--pf-ink-muted)] px-0.5">
                        Toggle categories to include or exclude them from the pie chart (e.g. uncheck Taxes to hide anomalies).
                      </p>

                      <div className="max-h-60 overflow-y-auto space-y-1 pr-1 mt-1 card-scroll-container">
                        {allAvailableCategories.map((catName) => {
                          const isShown = !(props.spendingHiddenCategories || []).includes(catName);
                          const catStyle = getCategoryStyle(catName);
                          return (
                            <label
                              key={catName}
                              className={clsx(
                                'flex items-center justify-between p-1.5 rounded-lg border transition-all cursor-pointer text-xs',
                                isShown
                                  ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
                                  : 'bg-[var(--pf-surface-alt)]/40 border-[var(--pf-border)] text-[var(--pf-ink-muted)] opacity-60 hover:opacity-80'
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0 pr-2">
                                <input
                                  type="checkbox"
                                  checked={isShown}
                                  onChange={() => props.onToggleSpendingCategory?.(catName)}
                                  className="rounded border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-emerald-500 focus:ring-emerald-500/20 cursor-pointer w-3.5 h-3.5"
                                />
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: catStyle?.dot || '#71717A' }}
                                />
                                <span className="font-medium truncate">
                                  {getCategoryEmoji(catName)} {catName}
                                </span>
                              </div>
                              <span className={clsx('text-[10px] tabular-nums shrink-0 px-1.5 py-0.5 rounded', isShown ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]')}>
                                {isShown ? 'Shown' : 'Hidden'}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>,
                  document.body
                )}
              </div>
            )}
          </div>
          {!isH1 && (
            <p className="text-[11px] @card-std:text-xs mt-1 tabular-nums text-[var(--pf-ink-muted)]">
              Total Spend:{' '}
              <span className="font-semibold text-[var(--pf-ink)]">
                ${props.totalSpending.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0 pt-0.5">
          {isH1 && (
            <span className="text-[11px] font-semibold tabular-nums text-[var(--pf-ink)] whitespace-nowrap">
              ${Math.round(props.totalSpending).toLocaleString('en-US')}
            </span>
          )}
          <button
            type="button"
            onClick={() => props.setActiveTab('spending')}
            className="group pf-interactive-row pf-pressable text-xs text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span className="hidden @card-std:inline">Analysis</span>
            <span className="pf-nudge-diag">
              <ExternalLink className="w-3 h-3" />
            </span>
          </button>
        </div>
      </div>

      {props.spendingData.length === 0 ? (
        isH1 ? (
          <div className="flex-1 min-h-0 flex items-center justify-center text-center px-2 py-1 rounded-lg bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] truncate">
            <span className="truncate">No categorized spending</span>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center p-3 rounded-xl bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] my-auto text-xs text-[var(--pf-ink-muted)] space-y-1">
            <span className="text-[var(--pf-ink)] font-medium">No Categorized Spending</span>
            <span className="text-[11px] text-[var(--pf-ink-muted)] max-w-xs">
              No expense transactions recorded for this period. Use the Monthly Expense Tagging Center to review and tag expenses.
            </span>
          </div>
        )
      ) : isMobile ? (
        isH1 ? (
          <div className="flex flex-col justify-between w-full flex-1 min-h-0 my-auto gap-1.5 min-w-0">
            <div className="grid grid-cols-2 gap-1.5 w-full overflow-hidden min-w-0">
              {props.spendingData.slice(0, 2).map((entry, idx) => {
                const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                return (
                  <div key={entry.name} className="flex flex-col justify-center bg-[var(--pf-surface-alt)]/60 px-2 py-1 rounded-md border border-[var(--pf-border)] text-xs min-w-0 overflow-hidden">
                    <div className="flex items-center gap-1.5 min-w-0 w-full">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: getCategoryPieColor(entry.name, idx) }}
                      />
                      <span className="text-[var(--pf-ink-sec)] text-[10.5px] truncate font-medium">{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5 min-w-0">
                      <span className="font-semibold text-[var(--pf-ink)] text-[11px] whitespace-nowrap tabular-nums truncate">${Math.round(entry.value).toLocaleString()}</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">({pct.toFixed(0)}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <CardSegmentedBar
              items={props.spendingData.map((entry, idx) => {
                const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                return {
                  id: entry.name,
                  pct,
                  color: getCategoryPieColor(entry.name, idx),
                  title: `${entry.name}: $${entry.value} (${pct.toFixed(0)}%)`,
                  ariaLabel: `${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(0)}%)`,
                };
              })}
              size="micro"
              hoveredId={hoveredCategory}
              onSelect={(name) => handleClick(name)}
              ariaLabel="Monthly spending by category"
            />
          </div>
        ) : (() => {
          const defaultVisibleCount = isH2 ? 4 : isH4 ? 6 : 5;
          const primaryCategories = props.spendingData.slice(0, defaultVisibleCount);
          const overflowCategories = props.spendingData.slice(defaultVisibleCount);
          const hiddenCount = overflowCategories.length;
          const hoveredPct = hoveredItem && props.totalSpending > 0
            ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(1)
            : null;
          const renderMobileCategoryRow = (entry: { name: string; value: number }, idx: number) => {
            const color = getCategoryPieColor(entry.name, idx);
            const pctVal = props.totalSpending > 0 ? Math.round((entry.value / props.totalSpending) * 100) : 0;
            const isActive = hoveredCategory === entry.name;
            const isDimmed = hoveredCategory !== null && !isActive;
            return (
              <button
                key={entry.name}
                type="button"
                aria-pressed={isActive}
                onMouseEnter={() => handleEnter(entry.name)}
                onMouseLeave={handleLeave}
                onClick={() => handleClick(entry.name)}
                className={clsx(
                  'w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-md text-left transition-colors cursor-pointer min-w-0',
                  isActive ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/50',
                  isDimmed && 'opacity-45'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{entry.name}</span>
                </span>
                <span className="flex items-center gap-1.5 text-xs tabular-nums shrink-0">
                  <span className="font-semibold text-[var(--pf-ink)]">
                    ${Math.round(entry.value).toLocaleString()}
                  </span>
                  <span className="text-[11px] text-[var(--pf-ink-muted)] w-8 text-right">
                    {pctVal}%
                  </span>
                </span>
              </button>
            );
          };

          return (
            <div className="flex flex-col w-full gap-2.5 pt-0.5 min-w-0">
              <div
                role="img"
                aria-label={chartAriaLabel}
                className={clsx('w-full relative flex items-center justify-center shrink-0', isH2 ? 'h-[156px]' : 'h-[178px]')}
              >
                <div className="absolute inset-0">
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <PieChart accessibilityLayer={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="62%"
                        outerRadius="88%"
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                        rootTabIndex={-1}
                        isAnimationActive={false}
                        shape={renderPieSlice(4)}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) handleEnter(String(data.name));
                        }}
                        onMouseLeave={handleLeave}
                        onClick={(data: any) => {
                          if (data && data.name != null) handleClick(String(data.name));
                        }}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-mob-${index}`}
                            fill={getCategoryPieColor(entry.name, index)}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                  {hoveredItem ? (
                    <span
                      className="pf-donut-center-label text-[10px] font-semibold uppercase tracking-wider leading-snug max-w-[92px] truncate"
                      style={{ color: hoveredColor }}
                    >
                      {hoveredItem.name}
                    </span>
                  ) : (
                    <span className="pf-donut-center-label text-[10px] text-[var(--pf-ink-muted)] uppercase tracking-wider font-medium leading-snug whitespace-nowrap">
                      Total
                    </span>
                  )}
                  <CurrencyDisplay
                    value={hoveredItem ? hoveredItem.value : Math.round(props.totalSpending)}
                    showCents={false}
                    animate
                    compactLargeOnMobile={false}
                    className="pf-donut-center-value text-[17px] font-semibold text-[var(--pf-ink)] tracking-tight my-0.5 tabular-nums leading-tight"
                  />
                  {hoveredItem ? (
                    <span
                      className="pf-donut-center-sub text-[10px] font-medium px-1.5 py-0.5 rounded-full leading-none whitespace-nowrap"
                      style={{ color: hoveredColor, backgroundColor: `${hoveredColor}1A` }}
                    >
                      {hoveredPct}%
                    </span>
                  ) : (
                    <span className="pf-donut-center-sub text-[10px] text-[var(--pf-ink-muted)] leading-none whitespace-nowrap">
                      {props.spendingData.length} cats
                    </span>
                  )}
                </div>
              </div>

              <div className="w-full divide-y divide-[var(--pf-border)] border-t border-[var(--pf-border)]">
                {primaryCategories.map((entry, idx) => renderMobileCategoryRow(entry, idx))}
                {isMobileExpanded && overflowCategories.map((entry, idx) => renderMobileCategoryRow(entry, defaultVisibleCount + idx))}
              </div>

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setIsMobileExpanded((prev) => !prev)}
                  className="text-[11px] font-medium text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] self-start px-1.5 pt-0.5 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>{isMobileExpanded ? 'Show fewer' : `+${hiddenCount} more categories`}</span>
                  <ChevronDown className={clsx('w-3 h-3 transition-transform', isMobileExpanded && 'rotate-180')} />
                </button>
              )}
            </div>
          );
        })()
      ) : (
        isH1 ? (
          <div className="flex flex-row items-center justify-between gap-2 w-full flex-1 min-h-0 mt-1 min-w-0">
            <div className="flex-1 flex flex-col gap-1 min-w-0 overflow-hidden">
              {props.spendingData.slice(0, 2).map((entry, idx) => {
                const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                const isHovered = hoveredCategory === entry.name;
                return (
                  <div
                    key={entry.name}
                    onMouseEnter={() => handleEnter(entry.name)}
                    onMouseLeave={handleLeave}
                    onClick={() => handleClick(entry.name)}
                    className={clsx(
                      'flex items-center justify-between px-1.5 py-0.5 rounded-md border text-[11px] min-w-0 gap-1.5 cursor-pointer transition-colors',
                      isHovered
                        ? 'bg-[var(--pf-active-bg)] border-[var(--pf-border-strong)]'
                        : 'bg-[var(--pf-surface-alt)] border-[var(--pf-border)]'
                    )}
                  >
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: getCategoryPieColor(entry.name, idx) }}
                      />
                      <span className="text-[var(--pf-ink-sec)] text-[10.5px] truncate font-medium">{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-semibold text-[var(--pf-ink)] text-[10.5px] whitespace-nowrap tabular-nums">${Math.round(entry.value).toLocaleString()}</span>
                      <span className="hidden @card-std:inline text-[10px] text-[var(--pf-ink-muted)] tabular-nums">({pct.toFixed(0)}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {(() => {
              const h1CenterVal = hoveredItem ? hoveredItem.value : props.totalSpending;
              const h1CompactVal =
                Math.abs(h1CenterVal) >= 1000
                  ? `$${(h1CenterVal / 1000).toFixed(1)}k`
                  : `$${Math.round(h1CenterVal).toLocaleString()}`;
              return (
                <div
                  role="img"
                  aria-label={chartAriaLabel}
                  className="w-[54px] h-[54px] relative flex items-center justify-center shrink-0"
                >
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <PieChart accessibilityLayer={false} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="62%"
                        outerRadius="92%"
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                        rootTabIndex={-1}
                        isAnimationActive={false}
                        shape={renderPieSlice(2.5)}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) handleEnter(String(data.name));
                        }}
                        onMouseLeave={handleLeave}
                        onClick={(data: any) => {
                          if (data && data.name != null) handleClick(String(data.name));
                        }}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-h1-${index}`}
                            fill={getCategoryPieColor(entry.name, index)}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-1">
                    <span
                      className="pf-donut-center-value pf-donut-center-value-xs text-[8.5px] font-bold leading-none tabular-nums max-w-[30px] truncate"
                      style={{ color: hoveredItem ? hoveredColor : 'var(--pf-ink)' }}
                    >
                      {h1CompactVal}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : isH2 ? (
          <div className="w-full flex-1 min-h-0 flex flex-row items-center justify-between gap-3 py-1">
            <div className="w-1/2 h-full flex flex-col justify-center overflow-hidden pr-1.5">
              <div className="divide-y divide-[var(--pf-border)] w-full">
                {props.spendingData.slice(0, 4).map((entry, idx) => {
                  const color = getCategoryPieColor(entry.name, idx);
                  const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                  const isHovered = hoveredCategory === entry.name;
                  return (
                    <div
                      key={entry.name}
                      onMouseEnter={() => handleEnter(entry.name)}
                      onMouseLeave={handleLeave}
                      onClick={() => handleClick(entry.name)}
                      className={clsx(
                        'flex items-center justify-between py-2 px-2 rounded-lg transition-colors cursor-pointer text-xs min-w-0 gap-2',
                        isHovered ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/50'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span className="font-medium text-[var(--pf-ink)] text-xs leading-tight truncate">{entry.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span className="font-semibold text-xs text-[var(--pf-ink)] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                        <span className="text-[11px] text-[var(--pf-ink-muted)] w-10 text-right">{percentage}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              role="img"
              aria-label={chartAriaLabel}
              className="w-1/2 h-full min-h-[110px] relative flex items-center justify-center shrink-0"
            >
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <PieChart accessibilityLayer={false} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                  <Pie
                    data={props.spendingData}
                    cx="50%"
                    cy="50%"
                    innerRadius="58%"
                    outerRadius="78%"
                    paddingAngle={2}
                    dataKey="value"
                    nameKey="name"
                    stroke="none"
                    rootTabIndex={-1}
                    isAnimationActive={false}
                    shape={renderPieSlice(5)}
                    onMouseEnter={(data: any) => {
                      if (data && data.name != null) handleEnter(String(data.name));
                    }}
                    onMouseLeave={handleLeave}
                    onClick={(data: any) => {
                      if (data && data.name != null) handleClick(String(data.name));
                    }}
                  >
                    {props.spendingData.map((entry, index) => (
                      <Cell
                        key={`cell-h2-${index}`}
                        fill={getCategoryPieColor(entry.name, index)}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                <div className="flex flex-col items-center justify-center">
                  {hoveredItem ? (
                    <span
                      className="pf-donut-center-label text-[10px] font-semibold uppercase leading-snug px-1 text-center whitespace-normal"
                      style={{ color: hoveredColor }}
                    >
                      {hoveredItem.name}
                    </span>
                  ) : (
                    <span className="pf-donut-center-label text-[10px] text-[var(--pf-ink-muted)] uppercase tracking-wider font-medium leading-snug whitespace-nowrap">
                      Total
                    </span>
                  )}
                  <CurrencyDisplay
                    value={hoveredItem ? hoveredItem.value : Math.round(props.totalSpending)}
                    showCents={false}
                    animate
                    compactLargeOnMobile={false}
                    className="pf-donut-center-value text-sm font-bold text-[var(--pf-ink)] my-0.5"
                  />
                  {hoveredItem ? (
                    <span className="pf-donut-center-sub text-[10px] text-[var(--pf-ink-muted)] tabular-nums leading-none whitespace-nowrap">
                      {props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(0) : 0}%
                    </span>
                  ) : (
                    <span className="pf-donut-center-sub text-[10px] text-[var(--pf-ink-muted)] leading-none whitespace-nowrap">
                      {props.spendingData.length} cats
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full flex-1 min-h-0 flex flex-row items-center justify-between gap-4 py-1">
            <div className="w-1/2 h-full min-h-0 overflow-hidden pr-1.5 flex flex-col justify-center divide-y divide-[var(--pf-border)] py-1">
              {props.spendingData.slice(0, isH4 ? 7 : 5).map((entry, idx) => {
                const color = getCategoryPieColor(entry.name, idx);
                const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                const isHovered = hoveredCategory === entry.name;
                return (
                  <div
                    key={entry.name}
                    onMouseEnter={() => handleEnter(entry.name)}
                    onMouseLeave={handleLeave}
                    onClick={() => handleClick(entry.name)}
                    className={clsx(
                      'flex items-center justify-between py-2.5 px-2 rounded-lg transition-colors cursor-pointer min-w-0 gap-2',
                      isHovered
                        ? 'bg-[var(--pf-active-bg)]'
                        : 'hover:bg-[var(--pf-surface-alt)]/50'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="font-medium text-[var(--pf-ink)] text-xs sm:text-sm leading-snug truncate">{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                      <span className="font-semibold text-xs sm:text-sm text-[var(--pf-ink)] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                      <span className="text-xs text-[var(--pf-ink-muted)] w-11 text-right">{percentage}%</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              role="img"
              aria-label={chartAriaLabel}
              className="w-1/2 h-full min-h-[160px] sm:min-h-[200px] relative flex items-center justify-center shrink-0"
            >
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <PieChart accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                  <Pie
                    data={props.spendingData}
                    cx="50%"
                    cy="50%"
                    innerRadius="58%"
                    outerRadius="78%"
                    paddingAngle={2.5}
                    dataKey="value"
                    nameKey="name"
                    stroke="none"
                    rootTabIndex={-1}
                    isAnimationActive={false}
                    shape={renderPieSlice(6)}
                    onMouseEnter={(data: any) => {
                      if (data && data.name != null) handleEnter(String(data.name));
                    }}
                    onMouseLeave={handleLeave}
                    onClick={(data: any) => {
                      if (data && data.name != null) handleClick(String(data.name));
                    }}
                  >
                    {props.spendingData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={getCategoryPieColor(entry.name, index)}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                <div className="flex flex-col items-center justify-center">
                  {hoveredItem ? (
                    <span
                      className={clsx(
                        'pf-donut-center-label font-semibold uppercase tracking-wider leading-snug px-1 text-center whitespace-normal',
                        isH4 ? 'text-xs sm:text-sm' : 'text-[10px] sm:text-xs'
                      )}
                      style={{ color: hoveredColor }}
                    >
                      {hoveredItem.name}
                    </span>
                  ) : (
                    <span className={clsx(
                      'pf-donut-center-label text-[var(--pf-ink-muted)] uppercase tracking-wider font-medium leading-snug whitespace-nowrap',
                      isH4 ? 'text-xs sm:text-sm' : 'text-[10px] sm:text-xs'
                    )}>
                      {props.currentMonthName || 'Monthly'} Total
                    </span>
                  )}
                  <CurrencyDisplay
                    value={hoveredItem ? hoveredItem.value : Math.round(props.totalSpending)}
                    showCents={false}
                    secondary
                    animate
                    compactLargeOnMobile={false}
                    className={clsx(
                      'pf-donut-center-value font-bold text-[var(--pf-ink)] tracking-tight my-1',
                      isH4
                        ? (isWide ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl')
                        : (isWide ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl')
                    )}
                  />
                  {hoveredItem ? (
                    <span
                      className={clsx(
                        'pf-donut-center-sub font-medium px-2 py-0.5 rounded-full border leading-tight whitespace-nowrap',
                        isH4 ? 'text-xs' : 'text-[10px]'
                      )}
                      style={{
                        color: hoveredColor,
                        borderColor: `${hoveredColor}40`,
                        backgroundColor: `${hoveredColor}15`,
                      }}
                    >
                      {props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(1) : 0}% of spend
                    </span>
                  ) : (
                    <span className={clsx(
                      'pf-donut-center-sub text-[var(--pf-ink-muted)] font-medium leading-tight whitespace-nowrap',
                      isH4 ? 'text-xs' : 'text-[10px]'
                    )}>
                      {props.spendingData.length} Categories
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {props.spendingData.length > 0 && (
        <div className="sr-only"><table>
          <caption>{props.currentMonthName || 'Monthly'} spending by category</caption>
          <thead>
            <tr>
              <th>Category</th>
              <th>Amount</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            {props.spendingData.map((entry) => {
              const pct = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0.0';
              return (
                <tr key={entry.name}>
                  <td>{entry.name}</td>
                  <td>${Math.round(entry.value).toLocaleString()}</td>
                  <td>{pct}%</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      )}
    </div>
  );
};
