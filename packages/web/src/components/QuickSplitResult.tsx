import type { ReactNode } from 'react';
import { Money } from '@owewell/shared';
import type { CalculatedSplit } from '../lib/quickSplitResult';
import { MoneyText } from './MoneyText';
import { Icon } from './Icon';

function direction(net: number): string {
  return net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'You’re settled';
}

export function QuickSplitLink({ result }: { result: CalculatedSplit }): ReactNode {
  const { yourShareCents, yourNetCents } = result;
  return (
    <a href="#split-summary" className="split-see-result">
      <span>
        Your share<strong>{Money.fromCents(yourShareCents).format()}</strong>
      </span>
      <span>
        {direction(yourNetCents)}
        <strong>{Money.fromCents(Math.abs(yourNetCents)).format()}</strong>
      </span>
      <span className="split-view">
        View split <Icon name="chevron-down" size={15} />
      </span>
    </a>
  );
}

export function QuickSplitResult({
  result,
  nameById,
}: {
  result: CalculatedSplit;
  nameById: (id: string) => string;
}): ReactNode {
  const { yourNetCents: net, transfers, yourShareCents, grandTotal, named } = result;
  return (
    <section className="split-result">
      <div className="split-balance" aria-live="polite" aria-atomic="true">
        <p>{direction(net)}</p>
        <p className="split-balance-value" data-long={Math.abs(net) >= 100000}>
          <MoneyText cents={Math.abs(net)} compactFraction duration={0} />
        </p>
        <p className="split-receipt-line">
          <span>Your share</span> <strong>{Money.fromCents(yourShareCents).format()}</strong>
        </p>
      </div>
      <p className="split-receipt-line">
        <span>Bill total</span> <strong>{Money.fromCents(grandTotal).format()}</strong>
      </p>
      <p className="split-receipt-line">
        <span>Split between</span> <strong>{named.length} people</strong>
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
