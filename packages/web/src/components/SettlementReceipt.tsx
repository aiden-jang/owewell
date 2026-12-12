import { formatMoney as fmt } from '@owewell/shared';
import { PAYMENT_METHOD_LABELS } from '@owewell/core';
import { useState, type ReactNode } from 'react';
import type { SettlementReceiptData } from '../lib/settlementReceipt';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { MoneyText } from './MoneyText';

function BalanceCell({ cents }: { cents: number }): ReactNode {
  // Some screen readers skip punctuation, so say which way the balance runs.
  const amount = fmt(Math.abs(cents));
  const label = cents === 0 ? 'Settled up' : cents > 0 ? `Is owed ${amount}` : `Owes ${amount}`;
  const sign = cents === 0 ? '' : cents > 0 ? '+' : '−';
  return (
    <td aria-label={label}>
      {sign}
      {amount}
    </td>
  );
}

function PaymentBalances({ receipt }: { receipt: SettlementReceiptData }): ReactNode {
  const { changes, clearedNames, remainingTransfers, remainingCents } = receipt;
  const wide = changes.some(
    ({ beforeCents, afterCents }) => Math.max(Math.abs(beforeCents), Math.abs(afterCents)) >= 100_000,
  );
  return (
    <div className="payment-balances">
      <table aria-label="Payment balances" data-wide={wide}>
        <thead>
          <tr>
            <th scope="col">Balances</th>
            <th scope="col">Before</th>
            <th scope="col">Now</th>
          </tr>
        </thead>
        <tbody>
          {changes.map(({ userId, name, beforeCents, afterCents }) => (
            <tr key={userId}>
              <th scope="row">
                <span className="flex items-center gap-2.5">
                  <Avatar name={name} size="sm" />
                  <bdi>{name}</bdi>
                </span>
              </th>
              <BalanceCell cents={beforeCents} />
              <BalanceCell cents={afterCents} />
            </tr>
          ))}
        </tbody>
      </table>
      {remainingTransfers === 0 ? (
        <p className="flex items-center gap-2 text-pos">
          <Icon name="check" size={16} /> Everyone is settled
        </p>
      ) : (
        <p>
          {clearedNames.length > 0 &&
            `${clearedNames.join(' and ')} ${clearedNames.length === 1 ? 'is' : 'are'} clear. `}
          {fmt(remainingCents)} left in {remainingTransfers}{' '}
          {remainingTransfers === 1 ? 'transfer' : 'transfers'}
        </p>
      )}
    </div>
  );
}

export function SettlementReceipt({
  receipt,
  onClose,
  onUndo,
}: {
  receipt: SettlementReceiptData;
  onClose: () => void;
  onUndo?: () => Promise<void>;
}): ReactNode {
  const [undoing, setUndoing] = useState(false);
  const { settlement } = receipt;
  const recordedAt = new Date(settlement.createdAt);
  return (
    <section className="payment-receipt animate-rise" aria-labelledby="payment-receipt-title">
      <div className="payment-snapshot">
        <div className="payment-summary">
          <p role="status" id="payment-receipt-title">
            <Icon name="check" size={15} /> Payment recorded
          </p>
          <p
            className="payment-figure"
            style={{
              fontSize: `clamp(1.25rem, ${146 / fmt(settlement.amountCents).length}cqi, var(--payment-figure-size))`,
            }}
          >
            <MoneyText cents={settlement.amountCents} duration={0} compactFraction />
          </p>
          <p>
            {receipt.fromName} paid {receipt.toName}
            {settlement.method ? ` via ${PAYMENT_METHOD_LABELS[settlement.method]}` : ''}
          </p>
          <time
            dateTime={settlement.createdAt}
            title={recordedAt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'long' })}
          >
            {recordedAt.toLocaleDateString(undefined, { dateStyle: 'medium' })} ·{' '}
            {recordedAt.toLocaleTimeString(undefined, { timeStyle: 'short' })}
          </time>
        </div>
        <PaymentBalances receipt={receipt} />
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss payment receipt"
          className="payment-dismiss"
        >
          <Icon name="x" size={18} />
        </button>
      </div>
      <div className="payment-receipt-footer">
        <p>Recorded in owewell. No money was sent by the app.</p>
        {onUndo && (
          <button
            type="button"
            disabled={undoing}
            className="flex min-h-11 items-center gap-2 font-medium hover:underline disabled:opacity-50"
            onClick={async () => {
              if (undoing) return;
              setUndoing(true);
              try {
                await onUndo();
              } finally {
                setUndoing(false);
              }
            }}
          >
            <Icon name="undo" size={16} />
            {undoing ? 'Undoing…' : 'Undo this payment'}
          </button>
        )}
      </div>
    </section>
  );
}
