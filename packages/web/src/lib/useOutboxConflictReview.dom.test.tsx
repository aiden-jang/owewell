import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../components/Confirm';
import { drop, enqueue, type QueuedEdit } from './outbox';
import { useOutboxConflictReview } from './useOutboxConflictReview';

vi.mock('./expenses', () => ({
  expensesApi: {
    list: async () => [
      {
        id: 'dinner',
        description: 'Dinner',
        amountCents: 12000,
        payerId: 'a',
        splitMethod: 'EQUAL',
        date: '2026-10-10',
        createdAt: '2026-10-10T16:00:00Z',
        category: 'food',
        note: null,
        version: 4,
        splits: [
          { userId: 'a', owedCents: 6000 },
          { userId: 's', owedCents: 6000 },
        ],
      },
    ],
  },
}));
vi.mock('./groups', () => ({
  groupsApi: {
    get: async () => ({
      members: [
        { userId: 'a', displayName: 'Alex' },
        { userId: 's', displayName: 'Sam' },
      ],
    }),
  },
}));

const fields = { description: 'Dinner', payerId: 'a', category: 'food', expectedVersion: 3 } as const;
const total = {
  ...fields,
  splitMethod: 'EQUAL' as const,
  amountCents: 13200,
  participants: [{ userId: 'a' }, { userId: 's' }],
};

afterEach(() => localStorage.clear());

async function open(payload: QueuedEdit['payload'], changedAgain = false) {
  const entry: QueuedEdit = {
    kind: 'items' in payload ? 'edit-itemized' : 'edit',
    clientId: 'change',
    groupId: 'weekend',
    ownerId: 'a',
    queuedAt: 1,
    expenseId: 'dinner',
    description: payload.description,
    // An older summary may be stale. The decision must reflect the actual write.
    amountCents: 100,
    payload,
  };
  enqueue(entry);
  const decision = vi.fn();
  function Harness() {
    const { review } = useOutboxConflictReview();
    return (
      <button onClick={() => void review(entry, 'a', () => true, changedAgain).then(decision)}>Review</button>
    );
  }
  render(
    <ConfirmProvider>
      <Harness />
    </ConfirmProvider>,
  );
  const user = userEvent.setup();
  const trigger = screen.getByRole('button', { name: 'Review' });
  await user.click(trigger);
  const dialog = await screen.findByRole('dialog');
  return { user, dialog, trigger, decision };
}

it('compares the proposed total and shares and only applies the version reviewed', async () => {
  const { user, dialog, trigger, decision } = await open(total);
  expect(dialog).toHaveFocus();
  expect(dialog).toHaveAccessibleName(/Which total is right.*changed while you were offline/);
  expect(dialog).toHaveAccessibleDescription(
    'Dinner changed while you were offline. Your edit adds $12.00 to the group’s total.',
  );
  const table = within(screen.getByRole('table', { name: 'What changed' }));
  expect(table.getByRole('columnheader', { name: /Current tab/ })).toBeVisible();
  expect(table.getByRole('columnheader', { name: 'Your edit' })).toBeVisible();
  expect(table.getByRole('row', { name: /Total/ })).toHaveTextContent(/\$120\.00\$132\.00/);
  expect(table.getByRole('row', { name: /Sam/ })).toHaveTextContent(/\$60\.00\$66\.00/);
  await user.tab();
  expect(screen.getByRole('button', { name: 'Decide later' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('region', { name: 'Compare versions' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Keep theirs' })).toHaveFocus();
  await user.tab();
  await user.keyboard('{Enter}');
  expect(decision).toHaveBeenCalledWith({ status: 'apply', version: 4 });
  expect(trigger).toHaveFocus();
});

it('counts tax and tip for a cheaper itemized edit when the tab changed again', async () => {
  const { user, dialog, decision } = await open(
    {
      ...fields,
      taxCents: 800,
      tipCents: 1200,
      items: [{ name: 'Pasta', amountCents: 8800, participantIds: ['a', 's'] }],
    },
    true,
  );
  expect(dialog).toHaveAccessibleName(/changed again/);
  expect(dialog).toHaveAccessibleDescription(/removes \$12\.00 from the group’s total/);
  expect(screen.getByRole('row', { name: /Total/ })).toHaveTextContent('$108.00');
  await user.click(screen.getByRole('button', { name: 'Keep theirs' }));
  expect(decision).toHaveBeenCalledWith({ status: 'keep' });
});

it('shows the actual change for an unchanged total and lets the user postpone it', async () => {
  const { user, dialog, decision } = await open({ ...total, amountCents: 12000, note: 'Add to trip' });
  expect(dialog).toHaveAccessibleName(/Which version is right/);
  expect(dialog).toHaveAccessibleDescription(/Both versions total \$120.00/);
  expect(screen.getByRole('row', { name: /Note/ })).toHaveTextContent('Add to trip');
  expect(screen.queryByRole('row', { name: /Total/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Decide later' }));
  expect(decision).toHaveBeenCalledWith({ status: 'later' });
});

it('shows both names and drops the prompt without a choice if another tab resolves it', async () => {
  const { dialog, decision } = await open({ ...total, description: 'Sunday dinner' });
  expect(dialog).toHaveTextContent('“Dinner” for $120.00');
  expect(dialog).toHaveTextContent('“Sunday dinner” for $132.00');
  await act(async () => {
    drop('change');
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(decision).toHaveBeenCalledWith({ status: 'stale' });
});
