import type { ReactNode } from 'react';
import type { SharedGroupSummary } from '@owewell/core';
import { formatMoney as fmt } from '@owewell/shared';
import { Icon } from './Icon';
import { SpendingAmount } from './insights/SpendingUI';
import { SharedSpendBreakdown } from './SharedSpendBreakdown';

export function SharedReceipt({ summary }: { summary: SharedGroupSummary }): ReactNode {
  const { totalSpentCents, perPersonCents, totalSettledCents, suggested, breakdown } = summary;
  const hasActivity = totalSpentCents > 0 || totalSettledCents > 0;
  const hasBreakdown = totalSpentCents > 0 && breakdown.length > 0;
  return (
    <>
      <aside className="card shared-summary" aria-labelledby="shared-total">
        <div className="measure">
          <h2 id="shared-total">Total spent</h2>
          <span>
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
            </svg>
            Shared tab
          </span>
        </div>
        <SpendingAmount cents={totalSpentCents} />
        <p className="avg">{fmt(perPersonCents)} per person on average</p>
        {totalSettledCents > 0 && (
          <p className="avg">
            Settled so far <strong>{fmt(totalSettledCents)}</strong>
          </p>
        )}
        {suggested.length === 0 && (
          <p className="shared-note">
            {hasActivity ? 'All settled up. Nobody owes anybody.' : 'No expenses yet.'}
          </p>
        )}
      </aside>
      {(hasBreakdown || suggested.length > 0) && (
        <div className="card shared-breakdown">
          {hasBreakdown && <SharedSpendBreakdown breakdown={breakdown} total={totalSpentCents} />}
          {suggested.length > 0 && (
            <details className="shared-payments">
              <summary>
                Suggested payments <Icon name="chevron-down" size={16} />
              </summary>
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
            </details>
          )}
        </div>
      )}
    </>
  );
}
