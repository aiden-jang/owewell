import { formatMoney as fmt } from '@owewell/shared';
import { memo, type ReactNode } from 'react';
import { PAYMENT_METHOD_LABELS } from '@owewell/core';
import type { Expense } from '../lib/expenses';
import type { Settlement } from '../lib/settlements';
import type { GroupMember } from '../lib/groups';
import { expenseDay, fullDay } from '../lib/relativeTime';
import { todayStr } from '../lib/format';
import { shareOf } from '../lib/activityFilters';
import { CategoryGlyph } from './CategoryMark';
import { Icon } from './Icon';

export type Activity =
  | { kind: 'expense'; ts: number; expense: Expense }
  | { kind: 'settlement'; ts: number; settlement: Settlement };

type Props = {
  items: Activity[];
  members: GroupMember[];
  currentUserId: string | undefined;
  pendingEdits: Set<string>;
  onOpenExpense: (id: string) => void;
  onUndoSettlement: (id: string) => Promise<void>;
};

export function ActivityRows({ items, ...props }: Props): ReactNode {
  const year = todayStr().slice(0, 4);
  const dates = items.map((item) =>
    item.kind === 'expense' ? expenseDay(item.expense.date) : todayStr(new Date(item.settlement.createdAt)),
  );
  return items.map((item, index) => (
    <ActivityRow
      key={item.kind === 'expense' ? `e-${item.expense.id}` : `s-${item.settlement.id}`}
      {...props}
      item={item}
      index={index}
      day={dates[index] !== dates[index - 1] ? dates[index] : undefined}
      year={year}
    />
  ));
}

type RowProps = Omit<Props, 'items'> & {
  item: Activity;
  index: number;
  day: string | undefined;
  year: string;
};

const ActivityRow = memo(function ActivityRow({
  item,
  index,
  day,
  year,
  members,
  currentUserId,
  pendingEdits,
  onOpenExpense,
  onUndoSettlement,
}: RowProps): ReactNode {
  const nameOf = (userId: string): string =>
    members.find((m) => m.userId === userId)?.displayName ?? 'Someone';
  // Who actually paid an expense. For itemized receipts we read the per-item payers
  // (falling back to the expense payer), so a split-tab receipt reads honestly instead
  // of crediting one person.
  function payerSummary(e: Expense): string {
    const payers =
      e.splitMethod === 'ITEMIZED' && e.items && e.items.length > 0
        ? [...new Set(e.items.map((i) => i.payerId ?? e.payerId))]
        : [e.payerId];
    return payers.length === 1
      ? nameOf(payers[0]!)
      : payers.length === 2
        ? `${nameOf(payers[0]!)} & ${nameOf(payers[1]!)}`
        : `${payers.length} people`;
  }

  const methodLabel = {
    EQUAL: 'Split equally',
    ITEMIZED: 'Itemized',
    PERCENT: 'By percentage',
    SHARES: 'By shares',
    EXACT: 'Exact amounts',
  };
  const divider = day && (
    <time className="activity-date" dateTime={day}>
      {fullDay(day, {
        month: 'short',
        day: 'numeric',
        ...(day.startsWith(year) ? {} : { year: 'numeric' }),
      })}
    </time>
  );
  return item.kind === 'expense' ? (
    <li className="animate-rise" style={{ animationDelay: `${Math.min(index, 6) * 40}ms` }}>
      {divider}
      {/* The whole row opens the detail sheet, which also holds the edit and delete actions. */}
      <button
        type="button"
        onClick={() => onOpenExpense(item.expense.id)}
        aria-label={`${item.expense.description}, ${fmt(item.expense.amountCents)}. See details.`}
        className="expense-row flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-surface2"
      >
        <CategoryGlyph categoryKey={item.expense.category ?? 'other'} />
        <div className="activity-description">
          <span>{item.expense.description}</span>
          <span>
            {payerSummary(item.expense)} paid · {methodLabel[item.expense.splitMethod]}
            {item.expense.splits.length < members.length && ` · ${item.expense.splits.length} ways`}
          </span>
          {pendingEdits.has(item.expense.id) && <span>Your change is waiting for signal</span>}
        </div>
        <div className="activity-money tnum">
          <span>{fmt(item.expense.amountCents)}</span>
          {currentUserId && <span>Your share {fmt(shareOf(item.expense, currentUserId))}</span>}
        </div>
        <Icon name="chevron-right" size={16} className="text-faint" />
      </button>
    </li>
  ) : (
    <li className="animate-rise group" style={{ animationDelay: `${Math.min(index, 6) * 40}ms` }}>
      {divider}
      <div className="recorded-payment">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-pos/30 bg-pos/10 text-pos">
            <Icon name="check" size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-sm [overflow-wrap:anywhere]">
              <span className="font-medium">{nameOf(item.settlement.fromUserId)}</span>
              <span className="text-muted"> paid </span>
              <span className="font-medium">{nameOf(item.settlement.toUserId)}</span>
            </p>
            <p className="text-sm text-muted">
              {item.settlement.method ? PAYMENT_METHOD_LABELS[item.settlement.method] : 'Payment'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="tnum font-medium text-pos">{fmt(item.settlement.amountCents)}</span>
          <button
            type="button"
            onClick={() => void onUndoSettlement(item.settlement.id)}
            aria-label="Undo payment"
            className="tap grid h-8 w-8 place-items-center rounded-full text-faint opacity-100 transition hover:bg-surface2 hover:text-neg [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
          >
            <Icon name="undo" size={15} />
          </button>
        </div>
      </div>
    </li>
  );
});
