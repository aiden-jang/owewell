import type { ReactNode } from 'react';
import { Money, type Transfer } from '@owewell/shared';
import { MoneyText } from './MoneyText';

type Props = {
  transfers: Transfer[];
  yourId: string;
  yourShareCents: number | null;
  nameById: (id: string) => string;
  grandTotal: number;
  personCount: number;
};

export function QuickSplitResult({
  transfers,
  yourId,
  yourShareCents,
  nameById,
  grandTotal,
  personCount,
}: Props): ReactNode {
  const net = transfers.reduce((sum, { fromUserId, toUserId, amountCents }) => {
    if (fromUserId === yourId) return sum - amountCents;
    if (toUserId === yourId) return sum + amountCents;
    return sum;
  }, 0);
  const direction = net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'You’re settled';
  return (
    <section className="split-result">
      <div className="split-balance" aria-live="polite" aria-atomic="true">
        <p>{direction}</p>
        <p className="split-balance-value" data-long={Math.abs(net) >= 100000}>
          <MoneyText cents={Math.abs(net)} compactFraction duration={0} />
        </p>
        {yourShareCents !== null && (
          <p className="split-receipt-line">
            <span>Your share</span> <strong>{Money.fromCents(yourShareCents).format()}</strong>
          </p>
        )}
      </div>
      <p className="split-receipt-line">
        <span>Bill total</span> <strong>{Money.fromCents(grandTotal).format()}</strong>
      </p>
      <p className="split-receipt-line">
        <span>Split between</span> <strong>{personCount} people</strong>
      </p>
      <h3>Who owes what</h3>
      {transfers.length === 0 ? (
        <p>All settled up. Nobody owes anybody.</p>
      ) : (
        <ul>
          {transfers.map(({ fromUserId, toUserId, amountCents }) => {
            const from = nameById(fromUserId);
            const to = nameById(toUserId);
            return (
              <li key={`${fromUserId}-${toUserId}`} className="split-receipt-line">
                <span>
                  {from} {from === 'You' ? 'owe' : 'owes'} {to === 'You' ? 'you' : to}
                </span>
                <strong>{Money.fromCents(amountCents).format()}</strong>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
