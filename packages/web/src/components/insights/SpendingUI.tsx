import type { ReactNode, CSSProperties } from 'react';
import { categoryMeta, type ExpenseCategory } from '@owewell/core';
import { formatMoney } from '@owewell/shared';
import { Avatar } from '../Avatar';

const palette: Record<ExpenseCategory, string> = {
  lodging: 'var(--pine)',
  food: 'var(--rust)',
  transport: 'var(--blue)',
  entertainment: 'var(--gold)',
  groceries: 'var(--moss)',
  shopping: 'var(--p-cat-shopping)',
  utilities: 'var(--p-cat-utilities)',
  other: 'var(--p-cat-other)',
};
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

export function spendingColor(category: string): string {
  return palette[categoryMeta(category).key];
}

export function SpendingTag({ category }: { category: string | null }): ReactNode {
  const { key, label } = categoryMeta(category);
  return (
    <span className="tag" style={{ '--cat': palette[key] } as CSSProperties} title={label}>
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
        <path d={symbols[key]} />
      </svg>
    </span>
  );
}

export function SpendingAmount({ cents }: { cents: number }): ReactNode {
  const amount = formatMoney(cents);
  const [dollars, fraction] = amount.split('.');
  return (
    <span
      className="amount"
      data-size={amount.length > 14 ? 'wide' : amount.length > 10 ? 'medium' : undefined}
    >
      <span className="sr-only">{amount}</span>
      <span aria-hidden="true">
        {dollars}
        <small>.{fraction}</small>
      </span>
    </span>
  );
}

export function SpendingArt(): ReactNode {
  return <div className="art" aria-hidden="true" />;
}

type BannerProps = { name: string; count: number } & (
  { categories: number } | { dates: string; people: { userId: string; displayName: string }[] }
);
export function SpendingBanner(props: BannerProps): ReactNode {
  const { name, count } = props;
  const number = count + ' ' + (count === 1 ? 'person' : 'people');
  return (
    <section className="banner">
      <SpendingArt />
      <div className="banner-body">
        <span className="eyeline">{'dates' in props ? props.dates : 'Shared with you'}</span>
        <h1>{name}</h1>
        <div className="party">
          {'categories' in props ? (
            <span>
              {number} · {props.categories} {props.categories === 1 ? 'category' : 'categories'}
            </span>
          ) : (
            <>
              <span className="faces" aria-hidden="true">
                {props.people.slice(0, 6).map((m) => (
                  <Avatar key={m.userId} name={m.displayName} size="sm" />
                ))}
              </span>
              <span>{number}</span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
