import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { SettlementReceipt } from './SettlementReceipt';
import type { SettlementReceiptData } from '../lib/settlementReceipt';
const receipt: SettlementReceiptData = {
  settlement: {
    id: 'pay',
    fromUserId: 'a',
    toUserId: 'b',
    amountCents: 1200,
    method: 'cash',
    createdAt: '2026-10-14T12:00:00Z',
  },
  fromName: 'Ari',
  toName: 'Bo',
  changes: [
    { userId: 'a', name: 'Ari', beforeCents: -1200, afterCents: 0 },
    { userId: 'b', name: 'Bo', beforeCents: 1200, afterCents: 0 },
  ],
  clearedNames: ['Ari', 'Bo'],
  remainingTransfers: 0,
  remainingCents: 0,
};
test('a receipt exposes the recorded instant and lets its existing undo flow finish once', async () => {
  let finish!: () => void;
  const undo = vi.fn().mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  render(<SettlementReceipt receipt={receipt} onClose={() => {}} onUndo={undo} />);
  expect(screen.getByText(/2026/).getAttribute('datetime')).toBe(receipt.settlement.createdAt);
  fireEvent.click(screen.getByRole('button', { name: 'Undo this payment' }));
  const button = screen.getByRole('button', { name: 'Undoing…' });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(undo).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect(screen.getByRole('button', { name: 'Undo this payment' })).toBeEnabled();
});

test('shows the recorded amount and the result for each person without offering unavailable actions', () => {
  const close = vi.fn();
  render(<SettlementReceipt receipt={receipt} onClose={close} />);
  const card = within(screen.getByRole('region', { name: 'Payment recorded' }));
  expect(card.getByRole('status')).toHaveTextContent('Payment recorded');
  expect(card.getByText('Ari paid Bo via Cash')).toBeVisible();
  expect(card.getByText('Everyone is settled')).toBeVisible();
  expect(card.getByText(/no money was sent by the app/i)).toBeVisible();
  const table = card.getByRole('table', { name: 'Payment balances' });
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((el) => el.textContent),
  ).toEqual(['Balances', 'Before', 'Now']);
  expect(
    within(table)
      .getAllByRole('cell')
      .map((el) => el.textContent),
  ).toEqual(['−$12.00', '$0.00', '+$12.00', '$0.00']);
  expect(card.queryByRole('button', { name: /undo/i })).toBeNull();
  fireEvent.click(card.getByRole('button', { name: 'Dismiss payment receipt' }));
  expect(close).toHaveBeenCalledOnce();
});

test('a partial payment can clear just one participant while another transfer remains', () => {
  const partial = {
    ...receipt,
    settlement: { ...receipt.settlement, method: null },
    changes: [
      { userId: 'a', name: 'Ari', beforeCents: -1200, afterCents: 0 },
      { userId: 'b', name: 'Bo', beforeCents: 2000, afterCents: 800 },
    ],
    clearedNames: ['Ari'],
    remainingCents: 800,
    remainingTransfers: 1,
  };
  render(<SettlementReceipt receipt={partial} onClose={() => {}} />);
  expect(screen.getByText('Ari paid Bo')).toBeVisible();
  expect(screen.getByRole('cell', { name: 'Is owed $8.00' })).toHaveTextContent('+$8.00');
  expect(screen.getByText(/Ari is clear/)).toBeVisible();
  expect(screen.getByText(/\$8.00 left in 1 transfer$/)).toBeVisible();
  expect(screen.queryByText('Everyone is settled')).toBeNull();
});

test('the signed amounts reflect an overpayment that reverses what each person owes', () => {
  const overpaid = {
    ...receipt,
    changes: [
      { userId: 'a', name: 'Ari', beforeCents: -1000, afterCents: 200 },
      { userId: 'b', name: 'Bo', beforeCents: 1000, afterCents: -200 },
    ],
    clearedNames: [],
    remainingCents: 200,
    remainingTransfers: 1,
  };
  render(<SettlementReceipt receipt={overpaid} onClose={() => {}} />);
  expect(screen.getByRole('cell', { name: 'Is owed $2.00' })).toHaveTextContent('+$2.00');
  expect(screen.getByRole('cell', { name: 'Owes $2.00' })).toHaveTextContent('−$2.00');
  expect(screen.queryByText(/clear|settled/i)).toBeNull();
});
