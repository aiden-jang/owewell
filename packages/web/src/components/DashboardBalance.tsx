import { formatMoney as fmt } from '@owewell/shared';
import type { ReactNode } from 'react';
import { ReceiptFace } from './ReceiptFace';
import { MoneyText } from './MoneyText';

export function DashboardBalance({
  totals,
  hasActivity,
  othersStillOwe,
}: {
  totals: { owed: number; owe: number; net: number };
  hasActivity: boolean;
  othersStillOwe: boolean;
}): ReactNode {
  const square = totals.net === 0;
  const amount = Math.abs(totals.net);
  const showBreakdown = totals.owed > 0 && totals.owe > 0;
  return (
    <section className="receipt-paper tabs-balance" aria-label="Overall balance">
      <div className="tabs-net">
        <p>
          {square ? 'Across your active groups' : totals.net > 0 ? 'You’re owed overall' : 'You owe overall'}
        </p>
        {square && hasActivity ? (
          <p className="tabs-status">{othersStillOwe || showBreakdown ? "You're square" : 'All settled'}</p>
        ) : (
          <p className={`tabs-total ${fmt(amount).length > 9 ? 'tabs-total-long' : ''}`}>
            <MoneyText cents={amount} compactFraction duration={0} />
          </p>
        )}
      </div>
      {showBreakdown && (
        <dl className="tabs-breakdown" data-long={fmt(Math.max(totals.owed, totals.owe)).length > 10}>
          <div>
            <dt>owed to you</dt>
            <dd className="tnum">{fmt(totals.owed)}</dd>
          </div>
          <div>
            <dt>you owe</dt>
            <dd className="tnum">{fmt(totals.owe)}</dd>
          </div>
        </dl>
      )}
      <p className="tabs-note">
        {showBreakdown
          ? square
            ? 'The overall total combines both sides. Each group keeps its own balance.'
            : 'Active groups settle separately.'
          : hasActivity
            ? othersStillOwe && square
              ? 'Your balance is clear. Other members still have payments to record.'
              : 'Balances from active groups. Archived groups are excluded.'
            : 'Add your first expense in a group to start tracking balances.'}
      </p>
      <ReceiptFace />
    </section>
  );
}
