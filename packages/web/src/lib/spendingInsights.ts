import type { Expense } from '@owewell/core';
import { lensAmount, shareOf } from './activityFilters';
import { expenseDay, fullDay } from './relativeTime';

export type SpendingEntry = { expense: Expense; cents: number };
export interface SpendingDay {
  date: string;
  entries: SpendingEntry[];
  cents: number;
}

export function spendingDateRange(expenses: Expense[]): string {
  let first = '',
    last = '';
  for (const e of expenses) {
    const day = expenseDay(e.date || e.createdAt);
    if (!first || day < first) first = day;
    if (day > last) last = day;
  }
  if (!first) return '';
  const format = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return format.formatRange(new Date(first), new Date(last));
}

export function spendingDayLabel(date: string): string {
  return fullDay(date, {
    month: 'short',
    weekday: 'short',
    day: 'numeric',
    ...(date.startsWith(String(new Date().getFullYear())) ? {} : { year: 'numeric' }),
  });
}

export function spendingDays(entries: SpendingEntry[]): SpendingDay[] {
  const days = new Map<string, SpendingDay>();
  for (const entry of entries) {
    const date = expenseDay(entry.expense.date || entry.expense.createdAt);
    const day = days.get(date) ?? { date, entries: [], cents: 0 };
    day.entries.push(entry);
    day.cents += entry.cents;
    days.set(date, day);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function spendingEntries(expenses: Expense[]): SpendingEntry[] {
  return expenses
    .map((expense) => ({ expense, cents: expense.amountCents }))
    .sort(
      (a, b) =>
        (b.expense.date || b.expense.createdAt).localeCompare(a.expense.date || a.expense.createdAt) ||
        b.expense.createdAt.localeCompare(a.expense.createdAt),
    );
}

export function personEntries(
  entries: SpendingEntry[],
  personId: string,
  mode: 'paid' | 'share',
): SpendingEntry[] {
  return entries
    .map(({ expense }) => ({
      expense,
      cents: mode === 'paid' ? lensAmount(expense, personId, 'paid') : shareOf(expense, personId),
    }))
    .filter((e) => e.cents > 0);
}

export function spendingTotal(entries: SpendingEntry[]): number {
  return entries.reduce((sum, e) => sum + e.cents, 0);
}
