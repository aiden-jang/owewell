import type { Balance, Expense } from '@owewell/core';
import { formatMoney as fmt } from '@owewell/shared';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import type { GroupRecap } from '../lib/groupRecap';
import type { Settlement } from '../lib/settlements';
import { spendingDateRange } from '../lib/spendingInsights';
import { useShareAction } from '../lib/useShareAction';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { SettledMark } from './SettledMark';
import { useToast } from './Toast';
import { SpendingAmount, SpendingArt, SpendingTag } from './insights/SpendingUI';

interface RecapProps {
  groupName: string;
  recap: GroupRecap;
  expenses: Expense[];
  settlements: Settlement[];
  memberCount: number;
  viewer?: Balance | undefined;
}

function ShareRecap({ groupName, text }: { groupName: string; text: string }): ReactNode {
  const toast = useToast();
  const { status, share } = useShareAction(toast.error);
  const [preview, setPreview] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className="primary"
        aria-expanded={preview}
        aria-controls={id}
        onClick={() => setPreview(!preview)}
      >
        <Icon name={preview ? 'x' : 'share'} size={17} />
        {preview ? 'Close preview' : 'Preview shared recap'}
      </button>
      <section className="sharetext" id={id} aria-label="Recap preview" hidden={!preview}>
        {preview && (
          <>
            <p>{text}</p>
            <button
              type="button"
              className="primary"
              disabled={status !== null}
              onClick={() =>
                void share({
                  title: `${groupName} is settled`,
                  text,
                  failureMessage: 'Could not share the settled recap.',
                })
              }
            >
              <Icon name="share" size={17} />
              <span aria-live="polite">
                {status === 'sharing'
                  ? 'Opening…'
                  : status === 'shared'
                    ? 'Recap shared'
                    : status === 'copied'
                      ? 'Recap copied'
                      : 'Share recap'}
              </span>
            </button>
          </>
        )}
      </section>
    </>
  );
}

export function WrappedRecap({
  groupName,
  recap,
  expenses,
  settlements,
  memberCount,
  viewer,
}: RecapProps): ReactNode {
  const { totalCents, largest, topCategory, mostFrequent, daysOpen } = recap;
  const people = `${memberCount} ${memberCount === 1 ? 'person' : 'people'}`;
  const days = `${daysOpen} ${daysOpen === 1 ? 'day' : 'days'}`;
  const counts = `${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'} · ${settlements.length} ${settlements.length === 1 ? 'payment' : 'payments'} recorded`;
  const text = [
    `${groupName} is all settled ✓`,
    `${fmt(totalCents)} split across ${people}`,
    counts,
    topCategory &&
      `Top category · ${topCategory.emoji} ${topCategory.label} (${fmt(topCategory.amountCents)})`,
    largest && `Biggest expense · ${largest.description} (${fmt(largest.amountCents)})`,
    daysOpen && `Tab open for ${days}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <section className="settled-recap spending-view" aria-label="The settled tab">
      <div className="keepsake">
        <SpendingArt />
        <div className="stamp" aria-hidden="true">
          <SettledMark />
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ '--ray': `${40 * i}deg` } as CSSProperties} />
          ))}
        </div>
        <p className="eyeline">{spendingDateRange(expenses)}</p>
        <p className="recap-name">{groupName}</p>
        <h2>All settled.</h2>
        <p>
          {people}
          {daysOpen > 0 && `, ${days}`}, nothing left to pay.
        </p>
      </div>
      <div className="card highlights">
        <div className="measure">
          Total spent <span>{people}</span>
        </div>
        <SpendingAmount cents={totalCents} />
        <p className="avg">{counts}</p>
        <ul className="facts">
          {largest && (
            <li>
              <SpendingTag category={largest.category} />
              <span>
                Biggest expense<b>{largest.description}</b>
              </span>
              <b>{fmt(largest.amountCents)}</b>
            </li>
          )}
          {mostFrequent && (
            <li>
              <SpendingTag category={mostFrequent.key} />
              <span>
                Most frequent<b>{mostFrequent.label}</b>
              </span>
              <b>
                {mostFrequent.count} {mostFrequent.count === 1 ? 'expense' : 'expenses'}
              </b>
            </li>
          )}
          {viewer && (
            <li>
              <Avatar name={viewer.displayName} />
              <span>
                Your share<b>{viewer.displayName}</b>
              </span>
              <b>{fmt(viewer.owedCents)}</b>
            </li>
          )}
        </ul>
        <ShareRecap key={text} groupName={groupName} text={text} />
      </div>
    </section>
  );
}
