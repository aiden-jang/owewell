import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Expense } from '../lib/expenses';
import type { GroupMember } from '../lib/groups';

/**
 * The receipt form, driven. The more dangerous of the two forms: a per-item payer, a per-item
 * participant list, and tax and tip riding on top of the lines are all places for a wrong number to
 * hide, and being wrong here writes data rather than drawing a bad screen.
 */

const createItemized = vi.fn<(g: string, p: Record<string, unknown>) => Promise<Expense>>();
const updateItemized = vi.fn<(g: string, id: string, p: Record<string, unknown>) => Promise<Expense>>();
vi.mock('../lib/expenses', () => ({
  expensesApi: {
    createItemized: (g: string, p: Record<string, unknown>) => createItemized(g, p),
    updateItemized: (g: string, id: string, p: Record<string, unknown>) => updateItemized(g, id, p),
  },
}));

const enqueue = vi.fn<(row: unknown) => boolean>();
const offline = { value: false };
vi.mock('../lib/outbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/outbox')>()),
  enqueue: (row: unknown) => enqueue(row),
  isOffline: () => offline.value,
}));

const member = (userId: string, displayName: string): GroupMember => ({
  userId,
  displayName,
  email: null,
  role: 'MEMBER',
  joinedAt: '2026-01-01T00:00:00.000Z',
  isPlaceholder: false,
  venmoHandle: null,
  cashappCashtag: null,
  paypalHandle: null,
});

const MEMBERS = [member('a', 'Alice'), member('b', 'Bob')];

const receipt = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1',
  description: 'Nopa',
  amountCents: 5_000,
  payerId: 'a',
  splitMethod: 'ITEMIZED',
  category: 'food',
  createdAt: '2026-08-11T18:00:00.000Z',
  date: '2026-08-11T18:00:00.000Z',
  note: null,
  version: 7,
  splits: [],
  taxCents: 400,
  tipCents: 600,
  items: [{ name: 'Beer', amountCents: 2_000, participantIds: ['a', 'b'], payerId: 'a' }],
  ...over,
});

const onCreated = vi.fn();
const onQueued = vi.fn();

async function open(props: Record<string, unknown> = {}) {
  const user = userEvent.setup();
  const { AddItemizedExpenseForm } = await import('./AddItemizedExpenseForm');
  render(
    <AddItemizedExpenseForm
      groupId="g1"
      members={MEMBERS}
      onCreated={onCreated}
      onQueued={onQueued}
      {...props}
    />,
  );
  return user;
}

/** An item's own block, so its checkboxes and payer are not confused with another line's. */
const itemBlock = (n: number): HTMLElement =>
  screen.getByLabelText(`Item ${n} name`).closest<HTMLElement>('.receipt-item')!;

const submit = (user: Awaited<ReturnType<typeof open>>) =>
  user.click(screen.getByRole('button', { name: /Add receipt|Save changes/ }));

async function fillLine(user: Awaited<ReturnType<typeof open>>, n: number, name: string, amount: string) {
  await user.type(screen.getByLabelText(`Item ${n} name`), name);
  await user.type(screen.getByLabelText(`Item ${n} amount`), amount);
}

beforeEach(() => {
  offline.value = false;
  for (const fn of [createItemized, updateItemized, enqueue, onCreated, onQueued]) fn.mockReset();
  enqueue.mockReturnValue(true);
  createItemized.mockResolvedValue(receipt());
  updateItemized.mockResolvedValue(receipt({ version: 8 }));
  let n = 0;
  // Counted, so a queued retry reusing the pre-minted id is distinguishable from a fresh one.
  vi.stubGlobal('crypto', { ...globalThis.crypto, randomUUID: () => `cid-${++n}` });
});

describe('what a line has to have', () => {
  it.each([
    [
      'no name',
      async (u: Awaited<ReturnType<typeof open>>) => u.type(screen.getByLabelText('Item 1 amount'), '20'),
    ],
    [
      'no amount',
      async (u: Awaited<ReturnType<typeof open>>) => u.type(screen.getByLabelText('Item 1 name'), 'Beer'),
    ],
  ])('refuses a line with %s', async (_case, fill) => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fill(user);
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Each item needs a name, an amount, and at least one person.',
    );
    expect(createItemized).not.toHaveBeenCalled();
  });

  // A line nobody is on cannot be apportioned, so it would quietly vanish from everyone's share.
  it('refuses a line with nobody on it', async () => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    for (const m of MEMBERS) {
      await user.click(within(itemBlock(1)).getByRole('checkbox', { name: m.displayName }));
    }
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('at least one person');
    expect(createItemized).not.toHaveBeenCalled();
  });

  /*
   * A receipt with no lines is not a receipt, so the only line has no remove button at all rather
   * than one that silently does nothing. (`removeItem` refuses as well, belt and braces.)
   */
  it('offers no way to delete the only line, and offers one as soon as there are two', async () => {
    const user = await open();
    expect(screen.queryByLabelText('Remove item 1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add item' }));
    expect(screen.getByLabelText('Item 2 name')).toHaveFocus();
    expect(screen.getByLabelText('Remove item 1')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Remove item 2'));
    expect(screen.queryByLabelText('Item 2 name')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Item 1 name')).toHaveFocus();
    expect(screen.queryByLabelText('Remove item 1')).not.toBeInTheDocument();
  });
});

describe('tax and tip', () => {
  it('previews the signed-in person’s share including tax and tip', async () => {
    const user = await open({ ownerId: 'b' });
    await fillLine(user, 1, 'Beer', '20');
    await user.type(screen.getByLabelText('Tax'), '2');
    await user.type(screen.getByLabelText('Tip'), '4');
    expect(screen.getByText('Your share · about $13.00')).toBeVisible();

    await user.click(within(itemBlock(1)).getByRole('checkbox', { name: 'Bob' }));
    expect(screen.getByText('Your share $0.00')).toBeVisible();
  });

  it('counts blank as nothing rather than refusing', async () => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    await submit(user);
    await waitFor(() => expect(createItemized).toHaveBeenCalled());
    expect(createItemized.mock.calls[0]![1]).toMatchObject({ taxCents: 0, tipCents: 0 });
  });

  it('sends them in cents when given', async () => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    await user.type(screen.getByLabelText('Tax'), '1.75');
    await user.type(screen.getByLabelText('Tip'), '4');
    await submit(user);
    await waitFor(() => expect(createItemized).toHaveBeenCalled());
    expect(createItemized.mock.calls[0]![1]).toMatchObject({ taxCents: 175, tipCents: 400 });
  });

  // Unparseable is not the same as absent: booking it as zero makes the saved receipt disagree
  // with the printed one, and nothing downstream would notice.
  it('refuses a tax it cannot read rather than calling it zero', async () => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    const tax = screen.getByLabelText('Tax');
    await user.type(tax, 'about four');
    expect(tax).toHaveValue('');
    await user.type(tax, '.');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Check the tax and tip amounts.');
    expect(createItemized).not.toHaveBeenCalled();
  });

  it('adds the lines, the tax and the tip into the total on screen', async () => {
    const user = await open();
    await fillLine(user, 1, 'Beer', '20');
    await user.type(screen.getByLabelText('Tax'), '1.75');
    await user.type(screen.getByLabelText('Tip'), '4');
    expect(screen.getByText('$25.75')).toBeInTheDocument();
  });
});

describe('reviewing a receipt', () => {
  it('keeps line amounts editable and opens the participant list from the keyboard without dirtying a draft', async () => {
    const draftKey = 'review-receipt';
    const user = await open({ template: receipt(), ownerId: 'a', draftKey });
    const toggle = screen.getByRole('button', { name: 'Item 1 split and payer' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Alice & Bob · $10.00 each')).toBeVisible();
    expect(screen.getByText('2 people · $15.00 each')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add receipt' })).toHaveTextContent('Add receipt · $30.00');
    const amount = screen.getByLabelText('Item 1 amount');
    expect(amount).toBeVisible();
    amount.focus();
    await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(sessionStorage.getItem(draftKey)).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: 'Bob' }));
    await user.selectOptions(screen.getByLabelText('Item 1 paid by'), 'b');
    await user.click(toggle);
    expect(screen.getByText('Alice · Paid by Bob')).toBeVisible();
    expect(screen.queryByText('2 people · $15.00 each')).not.toBeInTheDocument();
    expect(screen.getByText('Your share · about $30.00')).toBeVisible();
    await submit(user);
    await waitFor(() => expect(createItemized).toHaveBeenCalled());
    expect(createItemized.mock.calls[0]![1]).toMatchObject({
      items: [{ payerId: 'b', participantIds: ['a'], amountCents: 2000 }],
    });
    expect(sessionStorage.getItem(draftKey)).toBeNull();
  });

  it('summarizes completed lines when adding another and keeps edits on reopening', async () => {
    const user = await open();
    await fillLine(user, 1, 'Tea', '8');
    await user.selectOptions(screen.getByLabelText('Item 1 paid by'), 'b');
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    const first = screen.getByRole('button', { name: 'Item 1 split and payer' });
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Alice & Bob · $4.00 each · Paid by Bob')).toBeVisible();
    expect(screen.getByLabelText('Item 2 name')).toHaveFocus();
    await user.click(first);
    expect(screen.getByLabelText('Item 1 paid by')).toHaveValue('b');
  });

  it('avoids promising an equal split for odd cents that could move when saved', async () => {
    const item = { name: 'Soup', participantIds: ['a', 'b'], amountCents: 501 };
    await open({
      ownerId: 'a',
      template: receipt({ items: [item, { ...item, participantIds: ['b', 'a'] }] }),
    });
    expect(screen.getByText('Your share · about $10.01')).toBeVisible();
    expect(screen.queryByText(/each$/)).not.toBeInTheDocument();
  });

  it('preserves optional fields after collapsing their section', async () => {
    const user = await open({ editing: receipt() });
    const more = screen.getByText('Category, date & note');
    await user.click(more);
    await user.type(screen.getByLabelText('Note'), 'Dinner with friends');
    await user.click(more);
    await submit(user);
    await waitFor(() => expect(updateItemized).toHaveBeenCalled());
    expect(updateItemized.mock.calls[0]![2]).toMatchObject({
      note: 'Dinner with friends',
      category: 'food',
      date: '2026-08-11',
    });
  });
});

describe('per-item payers', () => {
  it('defaults each line to whoever paid the receipt, and sends it', async () => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    await submit(user);
    await waitFor(() => expect(createItemized).toHaveBeenCalled());
    expect(createItemized.mock.calls[0]![1]).toMatchObject({
      items: [{ name: 'Beer', amountCents: 2_000, participantIds: ['a', 'b'], payerId: 'a' }],
    });
  });

  it('lets one line be paid by somebody else', async () => {
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    await user.selectOptions(screen.getByLabelText('Item 1 paid by'), 'b');
    await submit(user);
    await waitFor(() => expect(createItemized).toHaveBeenCalled());
    expect(createItemized.mock.calls[0]![1]).toMatchObject({ payerId: 'a', items: [{ payerId: 'b' }] });
  });
});

describe('reopening a receipt', () => {
  it('prefills the lines, tax and tip that were saved', async () => {
    await open({ editing: receipt() });
    expect(screen.getByLabelText('Item 1 name')).toHaveValue('Beer');
    expect(screen.getByLabelText('Item 1 amount')).toHaveValue('20.00');
    expect(screen.getByLabelText('Tax')).toHaveValue('4.00');
    expect(screen.getByLabelText('Tip')).toHaveValue('6.00');
  });

  /*
   * People who have left cannot be re-sent. Both the participant list and the per-item payer are
   * ids that were valid when the receipt was saved and may not be now.
   */
  it('drops participants who are no longer in the group', async () => {
    const user = await open({
      editing: receipt({
        items: [{ name: 'Beer', amountCents: 2_000, participantIds: ['a', 'gone'], payerId: 'a' }],
      }),
    });
    await submit(user);
    await waitFor(() => expect(updateItemized).toHaveBeenCalled());
    expect(updateItemized.mock.calls[0]![2]).toMatchObject({ items: [{ participantIds: ['a'] }] });
  });

  it('falls back to the receipt payer when the line payer has left', async () => {
    const user = await open({
      editing: receipt({
        items: [{ name: 'Beer', amountCents: 2_000, participantIds: ['a'], payerId: 'gone' }],
      }),
    });
    await submit(user);
    await waitFor(() => expect(updateItemized).toHaveBeenCalled());
    expect(updateItemized.mock.calls[0]![2]).toMatchObject({ items: [{ payerId: 'a' }] });
  });

  it('sends the version it was based on; a new receipt has none', async () => {
    const user = await open({ editing: receipt() });
    await submit(user);
    await waitFor(() => expect(updateItemized).toHaveBeenCalled());
    expect(updateItemized.mock.calls[0]![2]).toMatchObject({ expectedVersion: 7 });
  });
});

describe('when it cannot reach the server', () => {
  it('queues the receipt under the id the failed attempt used', async () => {
    offline.value = true;
    createItemized.mockRejectedValue(new Error('offline'));
    const user = await open();
    await user.type(screen.getByPlaceholderText('What was it for?'), 'Nopa');
    await fillLine(user, 1, 'Beer', '20');
    await submit(user);
    await waitFor(() => expect(enqueue).toHaveBeenCalled());
    expect(enqueue.mock.calls[0]![0]).toMatchObject({
      kind: 'itemized',
      clientId: 'cid-1',
      payload: { clientId: 'cid-1' },
    });
    expect(onQueued).toHaveBeenCalledWith('Nopa');
  });

  it('queues an edit as an edit-itemized', async () => {
    offline.value = true;
    updateItemized.mockRejectedValue(new Error('offline'));
    const user = await open({ editing: receipt() });
    await submit(user);
    await waitFor(() => expect(enqueue).toHaveBeenCalled());
    expect(enqueue.mock.calls[0]![0]).toMatchObject({ kind: 'edit-itemized', expenseId: 'e1' });
  });
});
