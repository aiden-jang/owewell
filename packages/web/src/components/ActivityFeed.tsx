import { formatMoney as fmt } from '@owewell/shared';
import { CategoryGlyph } from './CategoryMark';
import { ActivityRows, type Activity } from './ActivityRows';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { categoryMeta, PAYMENT_METHOD_LABELS } from '@owewell/core';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { SelectField } from './SelectField';
import { lensAmount, matchesPersonLens } from '../lib/activityFilters';
import type { Expense } from '../lib/expenses';
import type { GroupMember } from '../lib/groups';
import type { Settlement } from '../lib/settlements';
import type { QueuedCreate, QueuedSettlement } from '../lib/outbox';

// Category selection is controlled because the spend chart also changes it.

/** How much of the feed renders before asking. Deep enough that most groups never see the button. */
const ACTIVITY_PAGE = 50;

type Relation = 'involved' | 'owes' | 'paid';

/** A queued create or settlement: the two kinds that carry enough to draw a row of their own. */
export type PendingRow = QueuedCreate | QueuedSettlement;

export function ActivityFeed({
  expenses,
  settlements,
  members,
  currentUserId,
  pendingRows,
  pendingDeletes,
  pendingEdits,
  categoryFilter,
  onCategoryFilter,
  onOpenExpense,
  onUndoSettlement,
  breakdown,
}: {
  expenses: Expense[];
  settlements: Settlement[];
  members: GroupMember[];
  currentUserId: string | undefined;
  /** Writes that have not reached the server, shown above the ledger and not counted in it. */
  pendingRows: PendingRow[];
  /** Expense ids with a delete queued: their rows are already gone from the feed. */
  pendingDeletes: Set<string>;
  /** Expense ids with an edit queued: their rows say so rather than showing the unsent values. */
  pendingEdits: Set<string>;
  /** Controlled so the spend chart and feed share the category selection. */
  categoryFilter: string | null;
  onCategoryFilter: (key: string | null) => void;
  onOpenExpense: (expenseId: string) => void;
  onUndoSettlement: (settlementId: string) => Promise<void>;
  /**
   * Spending details for the group.
   *
   * The page owns the chart and its shared category filter.
   */
  breakdown?: ReactNode;
}): ReactNode {
  const [personFilter, setPersonFilter] = useState<string | null>(null);
  const [relationFilter, setRelationFilter] = useState<Relation>('involved');
  const [activityQuery, setActivityQuery] = useState('');

  const activity = useMemo<Activity[]>(() => {
    const items: Activity[] = [
      // A delete waiting to be sent hides its row. Without this the feed would show it again after a
      // reload — the server still has it — and the queue would delete it a second time on reconnect.
      ...expenses
        .filter((e) => !pendingDeletes.has(e.id))
        .map((e) => ({ kind: 'expense' as const, ts: new Date(e.date).getTime(), expense: e })),
      ...settlements.map((s) => ({
        kind: 'settlement' as const,
        ts: new Date(s.createdAt).getTime(),
        settlement: s,
      })),
    ];
    return items.sort((a, b) => b.ts - a.ts);
  }, [expenses, settlements, pendingDeletes]);

  // Index the rendered labels once per search, including payments and older rows.
  const query = activityQuery.trim().toLocaleLowerCase();
  const searching = query.length > 0;
  const searchFields = useMemo(() => {
    if (!searching) return null;
    const names = new Map(members.map((member) => [member.userId, member.displayName]));
    const memberName = (userId: string): string => names.get(userId) ?? '';
    return activity.map((item) => {
      const haystack =
        item.kind === 'expense'
          ? [
              item.expense.description,
              categoryMeta(item.expense.category).label,
              memberName(item.expense.payerId),
              ...(item.expense.items?.map((line) => memberName(line.payerId ?? item.expense.payerId)) ?? []),
              ...item.expense.splits.map((split) => memberName(split.userId)),
              fmt(item.expense.amountCents),
            ]
          : [
              memberName(item.settlement.fromUserId),
              memberName(item.settlement.toUserId),
              'payment',
              item.settlement.method ? PAYMENT_METHOD_LABELS[item.settlement.method] : '',
              fmt(item.settlement.amountCents),
            ];
      return haystack.map((value) => value.toLocaleLowerCase());
    });
  }, [activity, members, searching]);

  const visibleActivity = useMemo(() => {
    return activity.filter((item, index) => {
      if (categoryFilter || personFilter) {
        if (item.kind !== 'expense') return false;
        if (categoryFilter && (item.expense.category ?? 'other') !== categoryFilter) return false;
        if (!matchesPersonLens(item.expense, personFilter, relationFilter)) return false;
      }
      return !searchFields || searchFields[index]!.some((value) => value.includes(query));
    });
  }, [activity, categoryFilter, personFilter, query, relationFilter, searchFields]);

  // Filter the complete ledger before bounding rendered rows so older matches remain searchable.
  const scope = JSON.stringify([activityQuery, categoryFilter, personFilter, relationFilter]);
  const [pageWindow, setPageWindow] = useState({ scope, count: ACTIVITY_PAGE });
  const count = pageWindow.scope === scope ? pageWindow.count : ACTIVITY_PAGE;
  const shownActivity = visibleActivity.slice(0, count);
  const hiddenActivityCount = visibleActivity.length - shownActivity.length;
  const rowsRef = useRef<HTMLUListElement>(null);
  const nextFocus = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pageWindow.scope !== scope) {
      nextFocus.current = null;
      setPageWindow({ scope, count: ACTIVITY_PAGE });
      return;
    }
    if (nextFocus.current === null) return;
    rowsRef.current?.children[nextFocus.current]?.querySelector('button')?.focus();
    nextFocus.current = null;
  }, [count, scope, pageWindow.scope]);

  function clearFilters(): void {
    setActivityQuery('');
    onCategoryFilter(null);
    setPersonFilter(null);
    setRelationFilter('involved');
  }

  // The person lens scopes the feed and the total above it; the category filter is a drill-down from
  // the spend chart. The lens logic is pure and unit-tested in lib/activityFilters.
  const lensActive = personFilter !== null;
  /*
   * Summed over what is on screen, not over what the person lens alone matches. `lensTotal` knows
   * about the person filter and nothing else, so a category filter would leave the heading showing
   * the whole ledger's total.
   */
  const visibleTotal = visibleActivity.reduce(
    (sum, item) =>
      item.kind === 'expense' ? sum + lensAmount(item.expense, personFilter, relationFilter) : sum,
    0,
  );
  const filtering = Boolean(activityQuery || categoryFilter || personFilter);
  const posted = expenses.filter((expense) => !pendingDeletes.has(expense.id));
  const totalSpent = posted.reduce((sum, e) => sum + e.amountCents, 0);
  const firstCategory = posted[0]?.category ?? 'other';
  const sameCategory = posted.every((expense) => (expense.category ?? 'other') === firstCategory);
  const perPersonCents = members.length ? Math.round(totalSpent / members.length) : 0;

  return (
    <div className={totalSpent > 0 ? 'activity-layout' : undefined}>
      <div className="min-w-0">
        <div className="activity-tools">
          <h2 className="text-lg font-semibold tracking-tight">Recent activity</h2>
          {activity.length > 0 && (
            <details open={filtering || activity.length > 1}>
              <summary>
                {filtering ? 'Filtered activity' : 'All activity'} <Icon name="chevron-down" size={15} />
              </summary>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex min-w-[190px] flex-1 items-center gap-2 rounded-full border border-line bg-field px-3 py-1.5 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/10">
                  <span className="sr-only">Search activity</span>
                  <input
                    type="search"
                    value={activityQuery}
                    onChange={(event) => setActivityQuery(event.target.value)}
                    placeholder="Find dinner, Alex, $24…"
                    className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-faint"
                  />
                  {activityQuery && (
                    <button
                      type="button"
                      onClick={() => setActivityQuery('')}
                      aria-label="Clear activity search"
                      className="text-muted transition hover:text-ink"
                    >
                      <Icon name="x" size={13} />
                    </button>
                  )}
                </label>
                {/* Capped: a select is as wide as its longest option, and one long name pushes the
              search field onto its own line. */}
                <SelectField
                  value={personFilter ?? ''}
                  onChange={(e) => setPersonFilter(e.target.value || null)}
                  aria-label="Filter by person"
                  wrapperClassName="max-w-[8.5rem]!"
                  className={`truncate rounded-full border px-3 py-2 font-medium transition focus:border-accent ${
                    personFilter
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-field text-muted'
                  }`}
                >
                  <option value="">Anyone</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.userId === currentUserId ? 'You' : m.displayName}
                    </option>
                  ))}
                </SelectField>
                {personFilter && (
                  <SelectField
                    value={relationFilter}
                    onChange={(e) => setRelationFilter(e.target.value as typeof relationFilter)}
                    aria-label="Filter by relationship to the expense"
                    className="rounded-full border border-accent bg-accent-soft px-3 py-2 font-medium text-accent transition focus:border-accent"
                  >
                    <option value="involved">involved</option>
                    <option value="owes">owes</option>
                    <option value="paid">paid</option>
                  </SelectField>
                )}
                {categoryFilter && (
                  <button
                    type="button"
                    onClick={() => onCategoryFilter(null)}
                    aria-label={`Clear ${categoryMeta(categoryFilter).label} filter`}
                    className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 font-medium text-accent transition hover:bg-accent/15"
                  >
                    <CategoryGlyph categoryKey={categoryFilter} />
                    {categoryMeta(categoryFilter).label}
                    <Icon name="x" size={12} />
                  </button>
                )}
                {filtering && (
                  <>
                    <span className="text-faint">
                      {visibleActivity.length} {visibleActivity.length === 1 ? 'result' : 'results'}
                    </span>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-muted underline-offset-2 transition hover:text-ink hover:underline"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            </details>
          )}
        </div>
        {filtering && visibleTotal > 0 && (
          <p className="tnum mt-3 text-sm text-muted">
            {fmt(visibleTotal)}{' '}
            {lensActive && relationFilter !== 'involved'
              ? relationFilter === 'owes'
                ? 'owed'
                : 'paid'
              : 'spent'}
          </p>
        )}

        <section className="mt-2">
          {/* Align the icon with the first line when the lock note wraps. */}
          {settlements.length > 0 && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-faint">
              <Icon name="undo" size={13} className="mt-0.5 shrink-0" />
              Undo recorded payments to edit or remove expenses.
            </p>
          )}
          {pendingRows.length > 0 && (
            <ul className="activity-ledger panel mt-3" aria-label="Waiting to sync">
              {pendingRows.map((entry) => (
                <li
                  key={entry.clientId}
                  className="animate-rise flex items-center justify-between gap-3 border-b last:border-b-0 border-dashed border-line-strong px-4 py-3 opacity-70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-7 w-7 shrink-0 animate-pulse place-items-center rounded-full bg-surface2 text-faint">
                      <Icon name="share" size={13} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-muted">{entry.description}</p>
                      <p className="truncate text-sm text-faint">Waiting for signal · not counted yet</p>
                    </div>
                  </div>
                  <span className="tnum shrink-0 font-semibold text-muted">{fmt(entry.amountCents)}</span>
                </li>
              ))}
            </ul>
          )}
          {activity.length === 0 && pendingRows.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                tone="invite"
                icon="receipt"
                title="No expenses yet"
                body="Expenses and recorded payments will show up here."
              />
            </div>
          ) : filtering && visibleActivity.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
              Nothing in this ledger matches{activityQuery ? ` “${activityQuery.trim()}”` : ' these filters'}.{' '}
              <button
                type="button"
                onClick={clearFilters}
                className="font-medium text-accent hover:underline"
              >
                Clear search and filters
              </button>
            </div>
          ) : visibleActivity.length > 0 ? (
            /* One panel with hairline rows, not a stack of cards: a ledger is a list of the same
             kind of thing, and per-row borders made it read as a pile of objects. */
            <ul className="activity-ledger panel mt-3" ref={rowsRef}>
              <ActivityRows
                items={shownActivity}
                currentUserId={currentUserId}
                members={members}
                pendingEdits={pendingEdits}
                onOpenExpense={onOpenExpense}
                onUndoSettlement={onUndoSettlement}
              />
            </ul>
          ) : null}
          {hiddenActivityCount > 0 && (
            <button
              type="button"
              onClick={() => {
                nextFocus.current = count;
                setPageWindow({ scope, count: count + ACTIVITY_PAGE });
              }}
              className="mt-3 w-full rounded-2xl border border-line py-2.5 text-sm font-medium text-muted transition hover:bg-surface2 hover:text-ink"
            >
              Show {Math.min(ACTIVITY_PAGE, hiddenActivityCount)} older{' '}
              {hiddenActivityCount === 1 ? 'entry' : 'entries'}
            </button>
          )}
        </section>
      </div>
      {totalSpent > 0 && (
        <aside className="group-spending">
          {!filtering && (
            <>
              <h2>Spending together</h2>
              <p className="spending-total">{fmt(totalSpent)} spent</p>
              <p>
                {posted.length} {posted.length === 1 ? 'expense' : 'expenses'} · {members.length}{' '}
                {members.length === 1 ? 'person' : 'people'}
              </p>
              {sameCategory && (
                <p className="flex items-center justify-between gap-3">
                  <span>{categoryMeta(firstCategory).label}</span>
                  <strong>100%</strong>
                </p>
              )}
              {perPersonCents > 0 && <p className="spending-average">{fmt(perPersonCents)} per person</p>}
            </>
          )}
          {breakdown}
        </aside>
      )}
    </div>
  );
}
