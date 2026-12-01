import React, { useState, useMemo, useRef, useEffect } from 'react';
import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import {
  APP_CATEGORIES,
  AppCategory,
  getCategoryStyle,
  normalizeCategory,
} from '../../lib/transactionUtils';
import { CARD_DESIGN_RULES } from '../../cardDesignRules';

const SHORT_CATEGORY_LABELS: Partial<Record<AppCategory, string>> = {
  'Rental Property Expenses': 'Rental',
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
  'Transfers',
  'Other',
];

const CATEGORY_SWAP_HINTS: Partial<Record<AppCategory, AppCategory[]>> = {
  Dining: ['Groceries', 'Shopping', 'Entertainment'],
  Groceries: ['Dining', 'Shopping', 'Health / Beauty'],
  Shopping: ['Groceries', 'Rental Property Expenses', 'Health / Beauty'],
  'Rental Property Expenses': ['Utilities', 'Shopping', 'Rent'],
  Utilities: ['Rental Property Expenses', 'Subscriptions', 'Rent'],
  Subscriptions: ['Entertainment', 'Utilities', 'Shopping'],
  Transportation: ['Travel', 'Dining', 'Shopping'],
  Travel: ['Dining', 'Transportation', 'Entertainment'],
  'Health / Beauty': ['Shopping', 'Groceries', 'Dining'],
  Other: ['Shopping', 'Rental Property Expenses', 'Groceries', 'Dining'],
};

export function getShortCategoryLabel(category: string | null | undefined): string {
  const normalized = normalizeCategory(category);
  return SHORT_CATEGORY_LABELS[normalized] ?? normalized;
}

/**
 * Returns smart-ordered quick category suggestions for a transaction so the most
 * likely replacement sits within the first 2–3 horizontal chips (zero popup needed).
 */
export function getSmartQuickCategories(
  tx: { description?: string; name?: string; category?: string } | null | undefined,
  currentCategory: AppCategory,
  limit: number = CARD_DESIGN_RULES.transactionTagging.quickRailCount
): AppCategory[] {
  const text = `${tx?.description || ''} ${tx?.name || ''}`.toLowerCase();
  const ordered: AppCategory[] = [];
  const pushUnique = (cat: AppCategory) => {
    if (cat === 'Needs Review') return;
    if (!ordered.includes(cat)) ordered.push(cat);
  };

  // 1. Merchant keyword hints (e.g. hardware/plumbing -> Rental, markets -> Groceries)
  if (/(home depot|lowe'?s|ace hardware|plumb|electric|hvac|roof|handyman|hoa|property|repair|landscap|paint)/i.test(text)) {
    pushUnique('Rental Property Expenses');
    pushUnique('Shopping');
    pushUnique('Utilities');
  } else if (/(trader joe|whole\s?foods|costco|safeway|kroger|sprouts|h-e-b|market|grocer|supermarket|rose international|india cash|apna bazar|patel)/i.test(text)) {
    pushUnique('Groceries');
    pushUnique('Shopping');
    pushUnique('Dining');
  } else if (/(uber|lyft|shell|chevron|exxon|arco|fuel|gas|parking|fastrak|bart|caltrain|toll|auto|smog)/i.test(text)) {
    pushUnique('Transportation');
    pushUnique('Travel');
  } else if (/(airline|delta|united|american air|southwest|alaska|marriott|hilton|hyatt|airbnb|hotel|expedia)/i.test(text)) {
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
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Option A — Inline Pill-Rail Morph (Zero-Popup Transaction Tagging)
 *
 * Replaces a transaction row's metadata sub-line in place with a horizontally
 * scrollable quick-chip rail plus an inline `More…` type-to-filter input that
 * reaches all 16 `APP_CATEGORIES` without opening any modal or floating popover.
 */
export const InlineCategoryPillRail: React.FC<InlineCategoryPillRailProps> = ({
  tx,
  currentCategory,
  onSelect,
  onCancel,
  compact = false,
  disabled = false,
  className,
}) => {
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (showSearch) {
      inputRef.current?.focus();
    }
  }, [showSearch]);

  const visibleCategories = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed) {
      return APP_CATEGORIES.filter((cat) => {
        const short = getShortCategoryLabel(cat).toLowerCase();
        return cat.toLowerCase().includes(trimmed) || short.includes(trimmed);
      });
    }
    return getSmartQuickCategories(
      tx,
      currentCategory,
      CARD_DESIGN_RULES.transactionTagging.quickRailCount
    );
  }, [tx, currentCategory, query]);

  return (
    <div
      role="listbox"
      aria-label="Choose transaction category"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
      className={clsx(
        'pf-rail-enter flex items-center gap-1.5 overflow-x-auto overflow-y-hidden no-scrollbar max-w-full min-w-0',
        compact ? 'mt-0.5' : 'mt-1',
        className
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
              'inline-flex items-center gap-1.5 rounded-md font-medium shrink-0 whitespace-nowrap transition-all cursor-pointer active:scale-[0.97] disabled:opacity-50',
              compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]',
              isCurrent
                ? 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/40'
                : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] hover:border-[var(--pf-accent)]/50 hover:bg-[var(--pf-active-bg)]'
            )}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: catStyle.dot }}
            />
            <span>{shortLabel}</span>
            {isCurrent && <Check className="w-2.5 h-2.5 shrink-0 opacity-85" />}
          </button>
        );
      })}

      {visibleCategories.length === 0 && (
        <span className="text-[11px] text-[var(--pf-ink-muted)] px-1 shrink-0 whitespace-nowrap">
          No match
        </span>
      )}

      {showSearch ? (
        <input
          ref={inputRef}
          type="text"
          value={query}
          aria-label="Filter categories"
          placeholder="Type tag…"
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
          className={clsx(
            'rounded-md outline-none shrink-0 bg-[var(--pf-canvas)] text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] border border-[var(--pf-accent)]/50 focus:border-[var(--pf-accent)]',
            compact ? 'px-1.5 py-0.5 text-[10px] w-24' : 'px-2 py-0.5 text-[11px] w-28'
          )}
        />
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            setShowSearch(true);
          }}
          title="Search all 16 categories"
          className={clsx(
            'rounded-md font-medium shrink-0 whitespace-nowrap transition-colors cursor-pointer border border-dashed border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:border-[var(--pf-ink-muted)]',
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          )}
        >
          More…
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
        className="p-1 rounded-md text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors shrink-0 cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
