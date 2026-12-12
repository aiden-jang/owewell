import { type ReactNode } from 'react';
import { formatMoney as fmt, correctionLine, participantLabels, type CorrectionField } from '@owewell/shared';
import { categoryMeta, type Expense, type GroupMember } from '@owewell/core';
import { lensAmount } from '../lib/activityFilters';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { MoneyText } from './MoneyText';

const SPLIT_METHOD_LABELS: Record<Expense['splitMethod'], string> = {
  EQUAL: 'Split equally',
  EXACT: 'Exact amounts',
  PERCENT: 'Split by percent',
  SHARES: 'Split by shares',
  ITEMIZED: 'Split between',
};

/** Shares are whole weights. Percentages arrive as basis points. */
function inputNote(method: string, value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (method === 'SHARES') return value === 1 ? '1 share' : `${value} shares`;
  if (method === 'PERCENT') return `${value / 100}%`;
  return null;
}

function ExpenseSummary({
  expense,
  viewerId,
  paidBy,
  multiplePayers,
  showNet,
}: {
  expense: Expense;
  viewerId: string | undefined;
  paidBy: string;
  multiplePayers: boolean;
  showNet: boolean;
}) {
  // The stored split is authoritative. Credits use the same per-item tax and tip allocation as the feed.
  const share = expense.splits.find((split) => split.userId === viewerId);
  const paid = viewerId ? lensAmount(expense, viewerId, 'paid') : 0;
  const net = paid - (share?.owedCents ?? 0);
  const category = categoryMeta(expense.category);
  return (
    <section className="detail-summary" aria-label="Expense summary">
      <div>
        <p>{paidBy} paid</p>{' '}
        <p className="detail-amount" data-long={fmt(expense.amountCents).length > 9}>
          <MoneyText cents={expense.amountCents} compactFraction duration={0} />
        </p>
      </div>
      <span>{category.label}</span>
      {(share || paid > 0) && (
        <div className="detail-impact">
          {multiplePayers && paid > 0 && (
            <span>
              You paid <strong>{fmt(paid)}</strong>
            </span>
          )}
          <span>
            Your share <strong>{fmt(share?.owedCents ?? 0)}</strong>
          </span>
          {/* An expense's net is historical once the group has recorded a payment. */}
          {showNet && paid > 0 && (
            <span>
              {net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'Your net'}{' '}
              <strong>{fmt(Math.abs(net))}</strong>
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function ReceiptLines({
  expense,
  label,
  multiplePayers,
}: {
  expense: Expense;
  label: (id: string) => string;
  multiplePayers: boolean;
}) {
  const items = expense.items ?? [];
  if (expense.splitMethod !== 'ITEMIZED' || !items.length) return null;
  const itemsTotal = items.reduce((sum, item) => sum + item.amountCents, 0);
  const allShared = items.every((item) => item.participantIds.length === expense.splits.length);
  return (
    <div className="detail-receipt">
      <h3>
        Receipt{' '}
        <span>
          {items.length} {items.length === 1 ? 'item' : 'items'} · {fmt(itemsTotal)}
        </span>
      </h3>
      <ul aria-label="Receipt lines">
        {items.map((item, i) => (
          <li key={i}>
            <span>
              {item.name}
              <span className={allShared && !multiplePayers ? 'sr-only' : 'text-faint'}>
                {' · '}
                {item.participantIds.length === expense.splits.length
                  ? 'shared'
                  : item.participantIds.map(label).join(', ')}
                {multiplePayers && ` · paid by ${label(item.payerId ?? expense.payerId)}`}
              </span>
            </span>
            <span>{fmt(item.amountCents)}</span>
          </li>
        ))}
        <li>
          <span>Tax</span>
          <span>{fmt(expense.taxCents ?? 0)}</span>
        </li>
        <li>
          <span>Tip</span>
          <span>{fmt(expense.tipCents ?? 0)}</span>
        </li>
      </ul>
    </div>
  );
}

export function ExpenseDetail({
  expense,
  members,
  viewerId,
  locked,
  archived,
  pendingEdit,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  expense: Expense;
  members: GroupMember[];
  viewerId: string | undefined;
  /** A payment has been recorded, so the ledger no longer takes edits. */
  locked: boolean;
  archived: boolean;
  pendingEdit?: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}): ReactNode {
  const names = participantLabels(members);
  const nameOf = (id: string): string => names.get(id) ?? 'Someone';
  const label = (id: string): string => (id === viewerId ? 'you' : nameOf(id));
  const payers =
    expense.splitMethod === 'ITEMIZED' && expense.items?.length
      ? [...new Set(expense.items.map((i) => i.payerId ?? expense.payerId))]
      : [expense.payerId];
  const paidBy =
    payers.length > 1 ? `${payers.length} people` : payers[0] === viewerId ? 'You' : nameOf(payers[0]!);
  const equalRounding =
    expense.splitMethod === 'EQUAL' && expense.splits.length > 1
      ? expense.splits.filter(
          (split) => split.owedCents > Math.floor(expense.amountCents / expense.splits.length),
        )
      : [];
  const payersOutsideSplit = payers.filter((p) => !expense.splits.some((s) => s.userId === p));
  return (
    <div className="expense-detail">
      {pendingEdit && (
        <p role="status" className="mb-3 text-sm text-muted">
          Showing the saved expense. Your edit is waiting to sync.
        </p>
      )}
      <ExpenseSummary
        expense={expense}
        viewerId={viewerId}
        paidBy={paidBy}
        multiplePayers={payers.length > 1}
        showNet={!locked && !archived}
      />
      <ReceiptLines expense={expense} label={label} multiplePayers={payers.length > 1} />
      <div className="detail-shares">
        <h3>
          {SPLIT_METHOD_LABELS[expense.splitMethod]}{' '}
          <span>
            <span className="sr-only">·</span> {expense.splits.length}{' '}
            {expense.splits.length === 1 ? 'person' : 'people'}
          </span>
        </h3>
        {payersOutsideSplit.length > 0 && (
          <p className="mb-2 text-xs text-muted first-letter:uppercase">
            {payersOutsideSplit.map(label).join(', ')} paid without taking a share
          </p>
        )}
        {equalRounding.length > 0 && (
          <p className="mb-2 text-xs leading-relaxed text-muted">
            The total doesn’t divide evenly. {equalRounding.map((split) => nameOf(split.userId)).join(', ')}
            {equalRounding.length === 1 ? ' has' : ' have'} one extra cent included below so the shares add up
            exactly.
          </p>
        )}
        <ul aria-label="Every share">
          {expense.splits.map((split) => {
            const note = inputNote(expense.splitMethod, split.inputValue);
            const me = split.userId === viewerId;
            return (
              <li key={split.userId} data-self={me}>
                <Avatar name={nameOf(split.userId)} size="sm" />
                <span>
                  {nameOf(split.userId)}
                  {me && ' (you)'}
                  {payers.includes(split.userId) && (!me || payers.length > 1) && (
                    <span className="text-muted"> · paid</span>
                  )}
                  {note && <span className="text-faint"> · {note}</span>}
                </span>
                <strong>{fmt(split.owedCents)}</strong>
              </li>
            );
          })}
        </ul>
      </div>

      {expense.note && (
        <p className="mt-5 whitespace-pre-line rounded-xl border border-line bg-surface2/50 px-3.5 py-3 text-sm text-muted">
          {expense.note}
        </p>
      )}

      {expense.lastEdit && (
        <p className="mt-4 text-xs text-faint">
          {correctionLine(
            expense.lastEdit.fields as CorrectionField[],
            nameOf(expense.lastEdit.byId),
            fmt(expense.lastEdit.formerAmountCents),
          )}
        </p>
      )}

      {locked && !archived && (
        <p className="mt-3 flex items-start gap-1.5 text-xs text-faint">
          <Icon name="undo" size={13} className="mt-0.5 shrink-0" />A payment&rsquo;s been recorded, so this
          is locked. Undo it to edit or remove this.
        </p>
      )}
      {!archived && (
        <div className="form-submit-bar detail-actions">
          {!locked && (
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete"
              title="Delete expense"
              className="text-neg hover:bg-neg/10"
            >
              <Icon name="trash" size={18} />
            </button>
          )}
          <button type="button" onClick={onDuplicate} className="hover:bg-surface2">
            <Icon name="copy" size={16} /> Duplicate
          </button>
          {!locked && (
            <button type="button" onClick={onEdit} className="btn-gradient">
              <Icon name="pencil" size={16} /> Edit
            </button>
          )}
        </div>
      )}
    </div>
  );
}
