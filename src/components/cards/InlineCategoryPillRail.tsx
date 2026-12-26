import React, { useState, useMemo, useRef, useEffect } from 'react';
import clsx from 'clsx';
import { Check, Search, X } from 'lucide-react';
import {
  APP_CATEGORIES,
  AppCategory,
  getCategoryStyle,
  normalizeCategory,
} from '../../lib/transactionUtils';
import { CARD_DESIGN_RULES } from '../../cardDesignRules';

const SHORT_CATEGORY_LABELS: Partial<Record<AppCategory, string>> = {
  'Rental Property Expenses': 'Rental Prop.',
  'Health / Beauty': 'Health',
  Transportation: 'Transport',
  Subscriptions: 'Subs',
};

const EVERYDAY_CATEGORY_ORDER: AppCategory[] = [
  'Groceries',
  'Dining',
  'Shopping',
  'Rental Property Expenses',
  'Transportation',
  'Subscriptions',
  'Utilities',
  'Travel',
  'Health / Beauty',
  'Entertainment',
  'Rent',
  'Taxes',
  'Charity',
  'Investment',
  'Transfers',
  'Other',
];

const CATEGORY_SWAP_HINTS: Partial<Record<AppCategory, AppCategory[]>> = {
  Dining: ['Groceries', 'Shopping', 'Entertainment'],
  Groceries: ['Dining', 'Shopping', 'Health / Beauty'],
  Shopping: ['Groceries', 'Rental Property Expenses', 'Health / Beauty'],
  'Rental Property Expenses': ['Shopping', 'Utilities', 'Other', 'Groceries'],
  Utilities: ['Rental Property Expenses', 'Subscriptions', 'Rent'],
  Subscriptions: ['Entertainment', 'Utilities', 'Shopping'],
  Transportation: ['Travel', 'Dining', 'Shopping'],
  Travel: ['Dining', 'Transportation', 'Entertainment'],
  'Health / Beauty': ['Shopping', 'Groceries', 'Dining'],
  Investment: ['Transfers', 'Rental Property Expenses', 'Other'],
  Other: ['Shopping', 'Rental Property Expenses', 'Groceries', 'Dining'],
};

export function getShortCategoryLabel(category: string | null | undefined): string {
  const normalized = normalizeCategory(category);
  return SHORT_CATEGORY_LABELS[normalized] ?? normalized;
}

/**
 * Returns smart-ordered quick category suggestions for a transaction so the most
 * likely replacement sits at the top of the inline wrapping grid (zero popup needed).
 */
export function getSmartQuickCategories(
  tx: { description?: string; name?: string; category?: string } | null | undefined,
  currentCategory: AppCategory,
  limit: number = CARD_DESIGN_RULES.transactionTagging.desktopQuickGridCount
): AppCategory[] {
  const text = `${tx?.description || ''} ${tx?.name || ''}`.toLowerCase();
  const ordered: AppCategory[] = [];
  const pushUnique = (cat: AppCategory) => {
    if (cat === 'Needs Review') return;
    if (!ordered.includes(cat)) ordered.push(cat);
  };

  // 1. Merchant keyword hints (e.g. escrow/title -> Investment, hardware/plumbing -> Rental Prop., markets -> Groceries)
  if (/(escrow|title\s+co|title\s+company|national\s+title|american\s+title|closing\s+funds|down\s*payment|earnest\s+money|home\s+purchase)/i.test(text)) {
    pushUnique('Investment');
    pushUnique('Transfers');
    pushUnique('Rental Property Expenses');
  } else if (/(home depot|lowe'?s|ace hardware|hardware|plumb|electric|hvac|roof|handyman|hoa|property|landlord|tenant|contractor|fence|gutter|flooring|locksmith|repair|landscap|paint)/i.test(text)) {
    pushUnique('Rental Property Expenses');
    pushUnique('Shopping');
    pushUnique('Utilities');
  } else if (/(trader joe|whole\s?foods|costco|safeway|kroger|sprouts|h-e-b|mini\s?mart|mart\b|market|grocer|supermarket|rose international|india cash|apna bazar|patel)/i.test(text)) {
    pushUnique('Groceries');
    pushUnique('Shopping');
    pushUnique('Dining');
  } else if (/(olive\s?garden|restaurant|italian|sushi|poke|pizza|burger|taco|cafe|coffee|bistro|grill|kitchen|diner|ramen|thai|pho|chipotle|panera|starbucks|philz)/i.test(text)) {
    pushUnique('Dining');
    pushUnique('Entertainment');
    pushUnique('Groceries');
  } else if (/(uber|lyft|shell|chevron|exxon|arco|fuel|gas|parking|fastrak|bart|caltrain|toll|auto|smog)/i.test(text)) {
    pushUnique('Transportation');
    pushUnique('Travel');
  } else if (/\b(airline|delta\s+air|united\s+air|american\s+air|southwest\s+air|alaska\s+air|marriott|hilton|hyatt|airbnb|hotel|expedia)\b/i.test(text)) {
    pushUnique('Travel');
    pushUnique('Dining');
    pushUnique('Transportation');
  } else if (/(netflix|spotify|hulu|disney|apple\.com|icloud|openai|anthropic|claude|google one|youtube|prime|nyt|substack)/i.test(text)) {
    pushUnique('Subscriptions');
    pushUnique('Entertainment');
  } else if (/(cvs|walgreens|pharmacy|dental|medical|clinic|hospital|salon|barber|spa|gym|fitness|equinox|sephora)/i.test(text)) {
    pushUnique('Health / Beauty');
    pushUnique('Shopping');
  } else if (/(pg&e|pge|water|trash|recology|xfinity|comcast|verizon|at&t|t-mobile|sonic|internet|electric)/i.test(text)) {
    pushUnique('Utilities');
    pushUnique('Rental Property Expenses');
    pushUnique('Subscriptions');
  } else if (/(irs|franchise tax|ftb|turbotax|cpa|tax)/i.test(text)) {
    pushUnique('Taxes');
    pushUnique('Other');
  } else if (/(masjid|mosque|islamic|charity|zakat|donation|gofundme|red cross|unicef)/i.test(text)) {
    pushUnique('Charity');
  }

  // 2. Contextual swap hints from the transaction's current category
  const swapHints = CATEGORY_SWAP_HINTS[currentCategory];
  if (swapHints) {
    swapHints.forEach(pushUnique);
  }

  // 3. Keep the current active category visible for context (when not Needs Review)
  if (currentCategory !== 'Needs Review') {
    pushUnique(currentCategory);
  }

  // 4. Fill remaining slots with frequent everyday categories
  for (const cat of EVERYDAY_CATEGORY_ORDER) {
    if (ordered.length >= limit) break;
    pushUnique(cat);
  }

  return ordered.slice(0, limit);
}

export interface InlineCategoryPillRailProps {
  tx: { id?: string; description?: string; name?: string; category?: string };
  currentCategory: AppCategory;
  onSelect: (category: AppCategory) => void;
  onCancel: () => void;
  onShowAllChange?: (showAll: boolean) => void;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Responsive Zero-Popup Wrapping Category Grid (`CARD_DESIGN_RULES.transactionTagging`)
 *
 * - Mobile (<768px): Option A 2-column wrapping thumb grid (`min-h-[42px]`, 14px labels,
 *   zero horizontal scroll) + 1-tap `All 15 tags` toggle so users never have to hunt or type.
 * - Desktop (>=768px): Compact 3–4 column wrapping pill grid (`md:grid-cols-3 @card-wide:grid-cols-4`)
 *   showing top 8 smart suggestions immediately alongside an auto-focused inline filter (`Enter` picks
 *   first match) + `All 15` toggle — zero horizontal scroll, zero popups.
 */
export const InlineCategoryPillRail: React.FC<InlineCategoryPillRailProps> = ({
  tx,
  currentCategory,
  onSelect,
  onCancel,
  onShowAllChange,
  compact = false,
  disabled = false,
  className,
}) => {
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Auto-focus desktop type-to-filter input without triggering virtual keyboard on mobile
  useEffect(() => {
    if (isDesktop) {
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isDesktop]);

  useEffect(() => {
    onShowAllChange?.(showAll || query.trim().length > 0);
  }, [showAll, query, onShowAllChange]);

  const orderedAllCategories = useMemo(
    () => getSmartQuickCategories(tx, currentCategory, EVERYDAY_CATEGORY_ORDER.length),
    [tx, currentCategory]
  );

  const quickLimit = isDesktop
    ? CARD_DESIGN_RULES.transactionTagging.desktopQuickGridCount
    : CARD_DESIGN_RULES.transactionTagging.mobileQuickGridCount;

  const visibleCategories = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed) {
      return orderedAllCategories.filter((cat) => {
        const short = getShortCategoryLabel(cat).toLowerCase();
        return cat.toLowerCase().includes(trimmed) || short.includes(trimmed);
      });
    }
    if (showAll) {
      return orderedAllCategories;
    }
    return orderedAllCategories.slice(0, quickLimit);
  }, [orderedAllCategories, quickLimit, showAll, query]);

  const toggleShowAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowAll((prev) => !prev);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }
      }}
      className={clsx('mt-2 md:mt-1.5 space-y-2 md:space-y-1.5 min-w-0', className)}
    >
      {/* Responsive Wrapping Grid: Mobile (<768px) strictly 2-col 42px thumb tiles; Desktop (>=768px) 3–5 col compact pills */}
      <div
        role="listbox"
        aria-label="Choose transaction category"
        className={clsx(
          'grid gap-2 md:gap-1.5 min-w-0',
          !isDesktop
            ? 'grid-cols-2'
            : showAll && !query.trim()
              ? 'grid-cols-3 @card-std:grid-cols-4 @card-wide:grid-cols-5'
              : 'grid-cols-3 @card-std:grid-cols-4'
        )}
      >
        {visibleCategories.map((cat) => {
          const catStyle = getCategoryStyle(cat);
          const isCurrent = cat === currentCategory;
          const shortLabel = getShortCategoryLabel(cat);

          return (
            <button
              key={cat}
              type="button"
              role="option"
              aria-selected={isCurrent}
              disabled={disabled}
              title={`Tag as ${cat}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(cat);
              }}
              className={clsx(
                'inline-flex items-center justify-between gap-2 text-left font-medium min-w-0 transition-all cursor-pointer active:scale-[0.97] disabled:opacity-50',
                // Mobile: spacious 42px thumb target with crisp 14px text; Desktop: compact wrapping pill
                'min-h-[42px] px-3 py-2 rounded-xl text-[14px] leading-tight',
                compact
                  ? 'md:min-h-[26px] md:px-2 md:py-0.5 md:rounded-md md:text-[11px]'
                  : 'md:min-h-[30px] md:px-2.5 md:py-1 md:rounded-md md:text-xs',
                isCurrent
                  ? 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/45'
                  : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] hover:border-[var(--pf-accent)]/50 hover:bg-[var(--pf-active-bg)]'
              )}
            >
              <span className="inline-flex items-center gap-2 md:gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 md:w-2 md:h-2 rounded-full shrink-0"
                  style={{ backgroundColor: catStyle.dot }}
                />
                <span className="truncate">{shortLabel}</span>
              </span>
              {isCurrent && <Check className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0 opacity-85" />}
            </button>
          );
        })}

        {visibleCategories.length === 0 && (
          <div className="col-span-2 md:col-span-3 @card-wide:col-span-4 py-2 text-xs text-[var(--pf-ink-muted)]">
            No matching categories for “{query}”
          </div>
        )}
      </div>

      {/* Bottom Action Bar: Mobile 1-tap All 15 + Cancel; Desktop instant filter + All 15 + Esc */}
      <div className="flex items-center justify-between gap-2 pt-0.5 min-w-0">
        {/* Desktop-only instant filter input (mobile uses 1-tap All 15 grid with zero keyboard popup) */}
        <div className="hidden md:flex items-center relative flex-1 max-w-[210px] min-w-0">
          <Search className="w-3 h-3 text-[var(--pf-ink-muted)] absolute left-2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            aria-label="Filter categories"
            placeholder="Filter tags + Enter…"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                if (visibleCategories.length > 0) {
                  onSelect(visibleCategories[0]);
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onCancel();
              }
            }}
            className="w-full pl-6 pr-2 py-1 rounded-md text-[11px] outline-none bg-[var(--pf-canvas)] text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] border border-[var(--pf-border-strong)] focus:border-[var(--pf-accent)]"
          />
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2 w-full md:w-auto shrink-0">
          {!query.trim() && (
            <button
              type="button"
              disabled={disabled}
              onClick={toggleShowAll}
              className={clsx(
                'font-semibold whitespace-nowrap transition-colors cursor-pointer border',
                'min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs',
                'md:min-h-[28px] md:px-2.5 md:py-1 md:rounded-md md:text-[11px]',
                showAll
                  ? 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border-[var(--pf-border-strong)] hover:text-[var(--pf-ink)]'
                  : 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border-[var(--pf-accent)]/35 hover:border-[var(--pf-accent)]/60'
              )}
            >
              {showAll
                ? `Show top ${quickLimit}`
                : `All ${orderedAllCategories.length} tags`}
            </button>
          )}

          <button
            type="button"
            aria-label="Cancel inline tagging"
            title="Cancel (Esc)"
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium md:min-h-[28px] md:px-2 md:py-1 md:rounded-md md:text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] border border-[var(--pf-border)] hover:bg-[var(--pf-surface-alt)] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5 md:w-3 md:h-3" />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    </div>
  );
};
