import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Balance, GroupMember } from '../lib/groups';
import { RecordPaymentForm } from './RecordPaymentForm';

const member = (userId: string, displayName: string): GroupMember => ({
  userId,
  displayName,
  email: null,
  role: 'MEMBER',
  joinedAt: '2026-08-01T00:00:00.000Z',
  isPlaceholder: false,
  venmoHandle: null,
  cashappCashtag: null,
  paypalHandle: null,
});

const MEMBERS = [member('a', 'Alice'), member('b', 'Bob')];
const BALANCES: Balance[] = [
  { userId: 'a', displayName: 'Alice', netCents: 4_000, paidCents: 8_000, owedCents: 4_000 },
  { userId: 'b', displayName: 'Bob', netCents: -4_000, paidCents: 0, owedCents: 4_000 },
];

function open() {
  render(
    <RecordPaymentForm
      groupId="g1"
      members={MEMBERS}
      defaultFromId="b"
      balances={BALANCES}
      onRecorded={vi.fn()}
    />,
  );
  return userEvent.setup();
}

describe('the amount field', () => {
  it('prefills a suggested transfer without recording it or locking the amount', async () => {
    const onRecorded = vi.fn();
    const user = userEvent.setup();
    render(
      <RecordPaymentForm
        groupId="g1"
        members={MEMBERS}
        defaultFromId="a"
        balances={BALANCES}
        suggestions={[
          { fromUserId: 'b', toUserId: 'a', fromName: 'Bob', toName: 'Alice', amountCents: 4000 },
        ]}
        onRecorded={onRecorded}
      />,
    );
    const preset = screen.getByRole('button', { name: /Bob pays Alice.*40\.00/ });
    expect(screen.getByLabelText('Who paid')).toHaveValue('b');
    expect(screen.getByLabelText('Paid to')).toHaveValue('a');
    expect(screen.getByLabelText('Amount')).toHaveValue('');
    await user.click(preset);
    expect(screen.getByLabelText('Who paid')).toHaveValue('b');
    expect(screen.getByLabelText('Paid to')).toHaveValue('a');
    expect(screen.getByLabelText('Amount')).toHaveValue('40.00');
    expect(preset).toHaveAttribute('aria-pressed', 'true');
    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), '25');
    expect(preset).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/Bob paid Alice/)).toHaveTextContent('Bob paid Alice $25.00 via Cash.');
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('summarizes the people, amount and selected method before recording', async () => {
    const user = open();
    await user.type(screen.getByLabelText('Amount'), '20');
    await user.selectOptions(screen.getByLabelText('Payment method'), 'zelle');
    expect(screen.getByText('Bob paid Alice', { exact: false })).toHaveTextContent(
      'Bob paid Alice $20.00 via Zelle.',
    );
    expect(screen.getByRole('button', { name: 'Record payment' })).toBeEnabled();
  });

  it('tidies a half-typed amount on blur, like every other money input', async () => {
    const user = open();
    const amount = screen.getByLabelText('Amount');
    await user.type(amount, '8.5');
    await user.tab();
    expect(amount).toHaveValue('8.50');
  });

  it('leaves a complete amount alone', async () => {
    const user = open();
    const amount = screen.getByLabelText('Amount');
    await user.type(amount, '12.34');
    await user.tab();
    expect(amount).toHaveValue('12.34');
  });

  /*
   * The symbol marks the field the form is about. Seven smaller money inputs deliberately go
   * without it — see the note on currencySymbol — so its presence here is a decision, not decoration.
   */
  it('is marked as money', () => {
    open();
    expect(screen.getByText('$')).toBeInTheDocument();
  });
});
