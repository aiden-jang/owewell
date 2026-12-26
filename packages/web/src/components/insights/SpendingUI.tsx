import type { ReactNode, CSSProperties } from 'react';
import { categoryMeta, type ExpenseCategory } from '@owewell/core';
import { formatMoney } from '@owewell/shared';
import { Avatar } from '../Avatar';
import { CategoryIcon } from '../CategoryMark';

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

export function spendingColor(category: string): string {
  return palette[categoryMeta(category).key];
}

export function SpendingTag({ category }: { category: string | null }): ReactNode {
  const { key, label } = categoryMeta(category);
  return (
    <span className="tag" style={{ '--cat': palette[key] } as CSSProperties} title={label}>
      <CategoryIcon category={key} />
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
