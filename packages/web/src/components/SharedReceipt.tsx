import type { ReactNode } from 'react';
import type { SharedGroupSummary } from '@owewell/core';
import { formatMoney as fmt } from '@owewell/shared';
import { MoneyText } from './MoneyText';
import { ReceiptFace } from './ReceiptFace';

export function SharedReceipt({ summary }: { summary: SharedGroupSummary }): ReactNode {
  const { totalSpentCents, perPersonCents, totalSettledCents, suggested } = summary;
  const hasActivity = totalSpentCents > 0 || totalSettledCents > 0;
  return (
    <aside className="shared-summary" aria-labelledby="shared-total">
      <h2 id="shared-total" className="text-xs text-muted">
        Spent together
      </h2>
      <ReceiptFace />
      <div
        className="shared-amount"
        style={{
          fontSize: `clamp(1.25rem, ${146 / fmt(totalSpentCents).length}cqi, var(--shared-amount-size))`,
        }}
      >
        <MoneyText cents={totalSpentCents} compactFraction />
      </div>
      <dl className="shared-totals">
        <div>
          <dt>Average per person</dt>
          <dd className="tnum">{fmt(perPersonCents)}</dd>
        </div>
        {totalSettledCents > 0 && (
          <div>
            <dt>Settled so far</dt>
            <dd className="tnum">{fmt(totalSettledCents)}</dd>
          </div>
        )}
      </dl>
      <h2 className="text-sm font-semibold">Who owes whom</h2>
      {suggested.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          {hasActivity ? 'All settled up. Nobody owes anybody.' : 'No expenses yet.'}
        </p>
      ) : (
        <ul>
          {suggested.map(({ fromName, toName, amountCents }, i) => (
            <li className="shared-transfer" key={i}>
              <span>
                {fromName} pays {toName}
              </span>
              <strong className="tnum">{fmt(amountCents)}</strong>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
