import { formatMoney as fmt } from '@owewell/shared';
import { useState, type ReactNode } from 'react';
import { payerSummary, shareOf } from '../../lib/activityFilters';
import { spendingDayLabel, type SpendingEntry } from '../../lib/spendingInsights';
import { Icon } from '../Icon';
import { SpendingTag } from './SpendingUI';

export interface ReceiptContext {
  viewerId: string | undefined;
  nameOf: (id: string) => string;
  amountLabel?: string;
}

export function SpendingRows({
  items,
  context,
  showDate = true,
}: {
  items: SpendingEntry[];
  context: ReceiptContext;
  showDate?: boolean;
}): ReactNode {
  const [active, setActive] = useState<string | null>(null);
  const { viewerId, nameOf, amountLabel } = context;
  if (!items.length) return <p className="hint">No expenses in this view.</p>;
  return (
    <div className="rows">
      {items.map(({ expense: e, cents }) => {
        const open = active === e.id;
        return (
          <div className="entry" key={e.id}>
            <button
              type="button"
              className="row"
              aria-expanded={open}
              onClick={() => setActive(open ? null : e.id)}
            >
              <SpendingTag category={e.category} />
              <span className="details">
                <b>{e.description}</b>{' '}
                <span>
                  {showDate && spendingDayLabel(e.date || e.createdAt) + ' · '}
                  {amountLabel ?? payerSummary(e, nameOf) + ' paid'}
                </span>
              </span>{' '}
              <strong>{fmt(cents)}</strong>
              <Icon name="chevron-down" size={15} />
            </button>
            {open && (
              <div className="detail">
                <span>
                  Bill total <b>{fmt(e.amountCents)}</b>
                </span>
                {amountLabel && (
                  <span>
                    Paid by <b>{payerSummary(e, nameOf)}</b>
                  </span>
                )}
                {viewerId && (
                  <span>
                    Your share <b>{fmt(shareOf(e, viewerId))}</b>
                  </span>
                )}
                <span>
                  Split between{' '}
                  <b>
                    {e.splits.length} {e.splits.length === 1 ? 'person' : 'people'}
                  </b>
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function expenseCount(n: number): string {
  return n + (n === 1 ? ' expense' : ' expenses');
}

export function ExpenseList({
  title,
  items,
  context,
  summary,
  children,
}: {
  title: string;
  items: SpendingEntry[];
  context: ReceiptContext;
  summary?: string | undefined;
  children?: ReactNode;
}): ReactNode {
  const [expanded, set] = useState(false);
  const limit = 6;
  const more = items.length > limit;
  return (
    <section className="card listcard">
      <div className="headrow">
        <div aria-live="polite" aria-atomic="true">
          <h2>{title}</h2>
          {summary && <p>{summary}</p>}
        </div>
        {children}
      </div>
      <SpendingRows items={expanded ? items : items.slice(0, limit)} context={context} />
      {more && (
        <button className="more" type="button" aria-expanded={expanded} onClick={() => set(!expanded)}>
          {expanded ? 'Show fewer' : 'See all ' + expenseCount(items.length)}
          <Icon name={expanded ? 'arrow-left' : 'chevron-right'} size={14} />
        </button>
      )}
    </section>
  );
}
