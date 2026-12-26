import type { CSSProperties, ReactNode } from 'react';
import { categoryMeta, type ExpenseCategory } from '@owewell/core';

const symbols: Record<ExpenseCategory, string> = {
  lodging: 'M3 10 12 3l9 7m-16-1v12h14V9M10 21v-7h4v7',
  food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-3 1-5 6-5 11h5',
  groceries: 'M3 9h18l-2 11H5L3 9Zm4 0 4-6m6 6-4-6M9 13v3m6-3v3',
  entertainment: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 0v2m0 3v2m0 3v2',
  transport: 'M4 11l2-6h12l2 6M3 18h18v-6l-1-1H4l-1 1v6Zm2 0v2m14-2v2M6 14h2m8 0h2',
  shopping: 'M5 7h14l2 14H3L5 7Zm4 2V6a3 3 0 0 1 6 0v3',
  utilities: 'M14 2 4 14h7l-1 8 10-12h-7z',
  other: 'M5 3h14v18l-3-2-4 2-4-2-3 2V3ZM8.5 7.5h7m-7 4h5',
};

export function CategoryIcon({ category }: { category: ExpenseCategory }): ReactNode {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[category]} />
    </svg>
  );
}

export function CategoryGlyph({ categoryKey }: { categoryKey: string }): ReactNode {
  const { key } = categoryMeta(categoryKey);
  return (
    <span
      aria-hidden
      className="category-glyph shrink-0"
      style={{ '--cat': `var(--p-cat-${key})` } as CSSProperties}
    >
      <CategoryIcon category={key} />
    </span>
  );
}

/** Where a category is a value being encoded. Same hue the charts give it, so they agree. */
export function CategoryDot({ categoryKey, label }: { categoryKey: string; label?: string }): ReactNode {
  return (
    <span
      // Decorative: every place this appears, the category is also named in text beside it.
      aria-hidden
      title={label}
      className="inline-block h-2 w-2 shrink-0 rounded-full align-middle"
      style={{ background: `var(--p-cat-${categoryKey}, var(--p-faint))` }}
    />
  );
}
