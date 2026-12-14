import { categoryMeta, type Expense, type ExpenseCategory } from '@owewell/core';
import type { Settlement } from './settlements';

export interface GroupRecap {
  totalCents: number;
  largest: Pick<Expense, 'description' | 'amountCents' | 'category'> | null;
  topCategory: { label: string; emoji: string; amountCents: number } | null;
  mostFrequent: { key: ExpenseCategory; label: string; count: number } | null;
  daysOpen: number;
}

export function buildGroupRecap(expenses: Expense[], settlements: Settlement[]): GroupRecap {
  let totalCents = 0;
  let largest: GroupRecap['largest'] = null;
  const categories = new Map<ExpenseCategory, { amountCents: number; count: number }>();
  let first = Infinity;
  let last = -Infinity;
  function recordDate(date: string): void {
    const time = Date.parse(date);
    if (!Number.isFinite(time)) return;
    first = Math.min(first, time);
    last = Math.max(last, time);
  }

  for (const { description, amountCents, category, date, createdAt } of expenses) {
    totalCents += amountCents;
    if (!largest || amountCents > largest.amountCents) largest = { description, amountCents, category };
    const { key } = categoryMeta(category);
    const totals = categories.get(key) ?? { amountCents: 0, count: 0 };
    totals.amountCents += amountCents;
    totals.count++;
    categories.set(key, totals);
    recordDate(date || createdAt);
  }
  for (const settlement of settlements) recordDate(settlement.createdAt);

  const ordered = [...categories].sort((a, b) => b[1].amountCents - a[1].amountCents);
  const top = ordered[0];
  const frequent = ordered.sort((a, b) => b[1].count - a[1].count)[0];
  return {
    totalCents,
    largest,
    topCategory: top
      ? {
          label: categoryMeta(top[0]).label,
          emoji: categoryMeta(top[0]).emoji,
          amountCents: top[1].amountCents,
        }
      : null,
    mostFrequent: frequent
      ? {
          key: frequent[0],
          label: categoryMeta(frequent[0]).label,
          count: frequent[1].count,
        }
      : null,
    daysOpen: first === Infinity ? 0 : Math.max(1, Math.ceil((last - first) / 86_400_000)),
  };
}
