import { useState, type ReactNode } from 'react';
import { formatMoney as fmt } from '@owewell/shared';
import type { Balance } from '@owewell/core';
import {
  personEntries,
  spendingDays,
  spendingTotal,
  spendingDayLabel,
  type SpendingEntry,
} from '../../lib/spendingInsights';
import { SpendingAmount } from './SpendingUI';
import { Avatar } from '../Avatar';
import { ExpenseList, SpendingRows, expenseCount, type ReceiptContext } from './SpendingRows';

type Mode = 'paid' | 'share';
type PersonalProps = { entries: SpendingEntry[]; context: ReceiptContext };

function SpendingSwitch({
  mode,
  change,
  personal = false,
}: {
  mode: Mode;
  change: (mode: Mode) => void;
  personal?: boolean;
}): ReactNode {
  return (
    <div className="seg" role="group" aria-label={personal ? 'Personal expenses' : 'Sort people by'}>
      <button type="button" aria-pressed={mode === 'paid'} onClick={() => change('paid')}>
        {personal ? 'I paid' : 'Paid'}
      </button>
      <button type="button" aria-pressed={mode === 'share'} onClick={() => change('share')}>
        {personal ? 'My share' : 'Share'}
      </button>
    </div>
  );
}

export function WhoPaid({
  entries,
  balances,
  context,
  total,
}: PersonalProps & { balances: Balance[]; total: number }): ReactNode {
  const [sort, order] = useState<Mode>('paid');
  const [id, set] = useState<string | null>(null);
  const value = (person: Balance) => (sort === 'paid' ? person.paidCents : person.owedCents);
  const sorted = [...balances].sort((a, b) => value(b) - value(a));
  const leader = balances.reduce<Balance | undefined>(
    (prev, b) => (!prev || b.paidCents > prev.paidCents ? b : prev),
    undefined,
  );
  if (!leader) return <p>No balances available.</p>;
  const person = balances.find((b) => b.userId === id) ?? leader;
  const paid = personEntries(entries, person.userId, 'paid');
  const peak = value(sorted[0]!) || 1;
  const { nameOf } = context;
  const amount = (b: Balance) => Math.round((100 * b.paidCents) / total);
  return (
    <div className="cols">
      <section className="card people">
        <div className="headrow">
          <h2>Who paid</h2>
          <SpendingSwitch mode={sort} change={order} />
        </div>
        <p className="explain">
          {nameOf(leader.userId)} covered <strong>{amount(leader)}%</strong> of the total.
        </p>
        <div className="pgrid colheads" aria-hidden="true">
          <span>Person</span>
          <span>Paid</span>
          <span>Share</span>
        </div>
        {sorted.map((b, i) => {
          const name = nameOf(b.userId) + (b.former ? ' (former)' : '');
          return (
            <button
              type="button"
              className="pgrid person"
              key={b.userId}
              aria-label={name + ', paid ' + fmt(b.paidCents) + ', share ' + fmt(b.owedCents)}
              aria-pressed={person === b}
              onClick={() => set(b.userId)}
            >
              <Avatar name={b.displayName} size="sm" />
              <b>{name}</b>
              <strong>{fmt(b.paidCents)}</strong>
              <span>{fmt(b.owedCents)}</span>
              <span className="ptrack">
                <i
                  style={{ width: (100 * value(b)) / peak + '%', animationDelay: Math.min(i, 6) * 45 + 'ms' }}
                />
              </span>
            </button>
          );
        })}
        <p className="hint">Shares show each person’s part of the expenses, before payments.</p>
      </section>
      <ExpenseList
        key={person.userId}
        title={nameOf(person.userId) + ' paid'}
        summary={expenseCount(paid.length) + ' · ' + fmt(spendingTotal(paid))}
        items={paid}
        context={{ ...context, amountLabel: nameOf(person.userId) + ' paid' }}
      >
        <Avatar name={person.displayName} />
      </ExpenseList>
    </div>
  );
}

export function MyActivity({
  entries,
  context,
  viewer,
}: PersonalProps & { viewer: Balance | undefined }): ReactNode {
  const [mode, set] = useState<Mode>('paid');
  if (!viewer) return <p>Your balance isn’t available.</p>;
  const own = mode === 'share',
    list = personEntries(entries, viewer.userId, mode);
  const net = viewer.netCents;
  const billPosition = viewer.paidCents - viewer.owedCents;
  const payments = net - billPosition;
  return (
    <div className="cols">
      <section className="card mine">
        <h2>My activity</h2>
        <SpendingSwitch mode={mode} change={set} personal />
        <div className="mineTotal" aria-live="polite">
          <SpendingAmount cents={spendingTotal(list)} />
          <p>
            {own ? 'Your portion of ' : 'You covered '}
            {expenseCount(list.length)}
          </p>
        </div>
        <div className="position">
          <span>{net > 0 ? 'You get back' : net < 0 ? 'You owe' : 'You’re settled'}</span>
          <strong>{fmt(Math.abs(net))}</strong>
        </div>
        <p className="hint">
          {fmt(viewer.paidCents)} paid − {fmt(viewer.owedCents)} your share
          {payments !== 0 && (
            <>
              <br />
              {payments > 0 ? '+ ' : '− '}
              {fmt(Math.abs(payments))} in net payments {payments > 0 ? 'sent' : 'received'}
            </>
          )}
        </p>
      </section>
      <section
        className="card listcard"
        aria-label={own ? 'Your shares by day' : 'Your payments on bills by day'}
      >
        {!list.length && (
          <p>{own ? 'You have no shares in these expenses.' : 'You haven’t paid for any expenses yet.'}</p>
        )}
        {spendingDays(list)
          .reverse()
          .map((day) => (
            <div key={day.date} className="byday">
              <div className="subhead">
                <b>{spendingDayLabel(day.date)}</b>
                <b>{fmt(day.cents)}</b>
              </div>
              <SpendingRows
                items={day.entries}
                context={{ ...context, amountLabel: own ? 'Your share' : 'You paid' }}
                showDate={false}
              />
            </div>
          ))}
      </section>
    </div>
  );
}
