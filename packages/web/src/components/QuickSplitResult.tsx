import type { ReactNode } from 'react';
import { Money, type Transfer } from '@owewell/shared';
import { ReceiptFace } from './ReceiptFace';

type Props = {
  transfers: Transfer[];
  yourId: string;
  yourShareCents: number | null;
  nameById: (id: string) => string;
};

export function QuickSplitResult({ transfers, yourId, yourShareCents, nameById }: Props): ReactNode {
  const net = transfers.reduce((sum, { fromUserId, toUserId, amountCents }) => {
    if (fromUserId === yourId) return sum - amountCents;
    if (toUserId === yourId) return sum + amountCents;
    return sum;
  }, 0);
  const direction = net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'You’re settled';
  return (
    <section className="split-result">
      <div className="split-balance" aria-live="polite">
        <ReceiptFace className="split-balance-mark" />
        <p>{direction}</p>
        <p className="tnum split-balance-value">{Money.fromCents(Math.abs(net)).format()}</p>
        {yourShareCents !== null && (
          <p className="text-sm text-muted">
            <span>Your share</span> {Money.fromCents(yourShareCents).format()}
          </p>
        )}
      </div>
      <h2 className="mt-5 text-sm font-semibold">Who owes what</h2>
      {transfers.length === 0 ? (
        <p className="mt-2 text-sm text-muted">All settled up. Nobody owes anybody.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {transfers.map(({ fromUserId, toUserId, amountCents }) => {
            const from = nameById(fromUserId);
            const to = nameById(toUserId);
            return (
              <li
                key={`${fromUserId}-${toUserId}`}
                className="flex items-start justify-between gap-3 py-3 text-sm"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-semibold">{from}</span> {from === 'You' ? 'owe' : 'owes'}{' '}
                  <span className="font-semibold">{to === 'You' ? 'you' : to}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {Money.fromCents(amountCents).format()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
