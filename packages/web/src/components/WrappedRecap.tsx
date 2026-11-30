import { formatMoney as fmt } from '@owewell/shared';
import { type ReactNode } from 'react';
import { Icon } from './Icon';
import { ReceiptFace } from './ReceiptFace';
import { useToast } from './Toast';
import { useShareAction } from '../lib/useShareAction';
import type { GroupRecap } from '../lib/groupRecap';
import type { Settlement } from '../lib/settlements';

export function WrappedRecap({
  groupName,
  recap,
  settlements,
  memberCount,
}: {
  groupName: string;
  recap: GroupRecap;
  settlements: Settlement[];
  memberCount: number;
}): ReactNode {
  const toast = useToast();
  const { status: recapShareStatus, share } = useShareAction(toast.error);

  // The final payment is a natural handoff point: someone usually wants to tell the group that
  // nothing is hanging over them anymore. Keep the recap factual and compact so it is useful in a
  // group chat without exposing the individual balance history again.
  function shareSettledRecap(): void {
    const paymentLabel = settlements.length === 1 ? 'payment' : 'payments';
    const highlights = [
      recap.topCategory
        ? `Top category: ${recap.topCategory.emoji} ${recap.topCategory.label} (${fmt(recap.topCategory.amountCents)})`
        : null,
      recap.largest
        ? `Biggest expense: ${recap.largest.description} (${fmt(recap.largest.amountCents)})`
        : null,
      recap.daysOpen ? `Tab open for ${recap.daysOpen} ${recap.daysOpen === 1 ? 'day' : 'days'}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    void share({
      title: `${groupName} is settled`,
      text: `${groupName} is all settled \u2713\n${fmt(recap.totalCents)} split across ${memberCount} people\n${settlements.length} ${paymentLabel} recorded${highlights ? `\n\n${highlights}` : ''}`,
      failureMessage: 'Could not share the settled recap.',
    });
  }

  return (
    <section className="settled-recap">
      <ReceiptFace className="settled-recap-mark" />
      <h2 className="editorial-title text-4xl">The settled tab</h2>
      <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">
        {groupName} · {memberCount} people
      </p>
      <dl className="mt-5 divide-y divide-line border-y border-line">
        <div className="recap-line">
          <dt>Total spent</dt>
          <dd>{fmt(recap.totalCents)}</dd>
        </div>
        {recap.largest && (
          <div className="recap-line">
            <dt>Biggest expense</dt>
            <dd>
              {recap.largest.description} · {fmt(recap.largest.amountCents)}
            </dd>
          </div>
        )}
        {recap.topCategory && (
          <div className="recap-line">
            <dt>Top category</dt>
            <dd>{recap.topCategory.label}</dd>
          </div>
        )}
        <div className="recap-line">
          <dt>Tab open</dt>
          <dd>
            {recap.daysOpen} {recap.daysOpen === 1 ? 'day' : 'days'}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={shareSettledRecap}
        disabled={recapShareStatus !== null}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3.5 py-2 text-sm font-semibold text-accent transition hover:border-accent/35 hover:bg-accent/10 active:scale-[0.98] disabled:cursor-default disabled:opacity-70"
      >
        <Icon name="share" size={14} />
        {recapShareStatus === 'sharing'
          ? 'Opening…'
          : recapShareStatus === 'shared'
            ? 'Recap shared'
            : recapShareStatus === 'copied'
              ? 'Recap copied'
              : 'Share recap'}
      </button>
    </section>
  );
}
