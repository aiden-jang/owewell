import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Expense } from '../lib/expenses';
import type { GroupMember } from '../lib/groups';

/**
 * The form every expense enters through, driven. The one place where a bug writes bad data rather
 * than drawing a bad screen, so the rules worth holding are the arithmetic ones: splits that must
 * reconcile, an idempotency key that must survive a retry, and a version that must not.
 */

const create = vi.fn<(groupId: string, payload: Record<string, unknown>) => Promise<Expense>>();
const update = vi.fn<(g: string, id: string, payload: Record<string, unknown>) => Promise<Expense>>();
vi.mock('../lib/expenses', () => ({
  expensesApi: {
    create: (g: string, p: Record<string, unknown>) => create(g, p),
    update: (g: string, id: string, p: Record<string, unknown>) => update(g, id, p),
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

const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1',
  description: 'Dinner',
  amountCents: 9_000,
  payerId: 'a',
  splitMethod: 'EQUAL',
  category: 'food',
  createdAt: '2026-08-11T18:00:00.000Z',
  date: '2026-08-11T18:00:00.000Z',
  note: null,
  version: 4,
  splits: [
    { userId: 'a', owedCents: 4_500 },
    { userId: 'b', owedCents: 4_500 },
  ],
  ...over,
});

const onCreated = vi.fn();
const onQueued = vi.fn();

async function open(props: Record<string, unknown> = {}) {
  const user = userEvent.setup();
  const { AddExpenseForm } = await import('./AddExpenseForm');
  render(
    <AddExpenseForm groupId="g1" members={MEMBERS} onCreated={onCreated} onQueued={onQueued} {...props} />,
  );
  return user;
}

async function fillBasics(user: Awaited<ReturnType<typeof open>>, amount = '90.00') {
  await user.type(screen.getByLabelText('What the expense was for'), 'Dinner');
  await user.type(screen.getByLabelText('Amount'), amount);
}

const submit = (user: Awaited<ReturnType<typeof open>>) =>
  user.click(screen.getByRole('button', { name: /Add expense|Save changes/ }));

beforeEach(() => {
  localStorage.clear();
  offline.value = false;
  for (const fn of [create, update, enqueue, onCreated, onQueued]) fn.mockReset();
  enqueue.mockReturnValue(true);
  create.mockResolvedValue(expense());
  update.mockResolvedValue(expense({ version: 5 }));
  // Counted, not constant: the queued row must carry the id minted BEFORE the request, and a stub
  // returning the same value every call cannot tell that apart from a freshly minted one — the test
  // would pass against a broken retry.
  let n = 0;
  vi.stubGlobal('crypto', { ...globalThis.crypto, randomUUID: () => `cid-${++n}` });
});

describe('the next expense', () => {
  it('keeps the count and viewer share in sync when participants change', async () => {
    const user = await open({ ownerId: 'a' });
    expect(screen.getByText('2 people')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '90' } });
    expect(screen.getByText('Your share $45.00 · split 2 ways')).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: 'Bob' }));
    expect(screen.getByText('1 person')).toBeVisible();
    expect(screen.getByText('Your share $90.00 · split 1 way')).toBeVisible();
  });

  it('keeps the chosen category and note after collapsing the optional fields', async () => {
    const user = await open();
    fireEvent.change(screen.getByLabelText('What the expense was for'), { target: { value: 'Dinner' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '90' } });
    const toggle = screen.getByText('Category, date & note');
    expect(screen.getByText('Groceries')).not.toBeVisible();
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Groceries' }));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Brought snacks' } });
    await user.click(toggle);
    await submit(user);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(create.mock.calls[0]![1]).toMatchObject({ category: 'groceries', note: 'Brought snacks' });
  });

  it('remembers the group split setup without reusing the last amount', async () => {
    const user = await open();
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Split method'), 'SHARES');
    await user.type(screen.getByLabelText('Shares for Alice'), '1');
    await user.type(screen.getByLabelText('Shares for Bob'), '1');
    await submit(user);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    cleanup();
    await open();
    expect(screen.getByLabelText('Split method')).toHaveValue('SHARES');
    expect(screen.getByLabelText('Amount')).toHaveValue('');
    expect(screen.getByLabelText('Shares for Alice')).toHaveValue('1');
  });

  it('falls back to the current roster when saved participants have left', async () => {
    localStorage.setItem(
      'owewell:split-preference:g1',
      JSON.stringify({ method: 'EQUAL', participants: ['gone'] }),
    );
    await open();
    expect(screen.getByRole('checkbox', { name: 'Alice' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Bob' })).toBeChecked();
  });
});

describe('what it refuses to send', () => {
  /*
   * Description and amount are natively `required`, so the browser stops an empty submit before
   * onSubmit runs and the form's own messages for those two never appear. Asserted as the browser
   * behaviour it is, rather than against the unreachable branches behind it.
   */
  it.each([['What the expense was for'], ['Amount']])('will not submit without %s', async (filled) => {
    const user = await open();
    await user.type(screen.getByLabelText(filled), filled === 'Amount' ? '10' : 'Dinner');
    await submit(user);
    expect(create).not.toHaveBeenCalled();
  });

  /*
   * `required` only checks that a field is non-empty, so spaces sail past it and reach the trim.
   * These two branches look unreachable next to the native attribute and are not.
   */
  it('rejects a description that is only spaces', async () => {
    const user = await open();
    await user.type(screen.getByLabelText('What the expense was for'), '   ');
    await user.type(screen.getByLabelText('Amount'), '10');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Add a short description.');
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects text while still validating an unfinished decimal', async () => {
    const user = await open();
    await user.type(screen.getByLabelText('What the expense was for'), 'Dinner');
    const amount = screen.getByLabelText('Amount');
    await user.type(amount, 'twelve');
    expect(amount).toHaveValue('');
    await user.type(amount, '.');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid amount.');
    expect(create).not.toHaveBeenCalled();
  });

  it('accepts decimal typing and pasting a formatted amount without changing its value', async () => {
    const user = await open();
    const amount = screen.getByLabelText('Amount');
    await user.type(amount, '12.a5');
    expect(amount).toHaveValue('12.5');
    await user.clear(amount);
    await user.paste('$1,234.56');
    expect(amount).toHaveValue('1234.56');
    await user.paste(' dollars');
    expect(amount).toHaveValue('1234.56');
  });

  it('refuses a zero amount rather than booking a free dinner', async () => {
    const user = await open();
    await fillBasics(user, '0');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Amount must be more than zero.');
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a split with nobody in it', async () => {
    const user = await open();
    await fillBasics(user);
    for (const m of MEMBERS) await user.click(screen.getByRole('checkbox', { name: m.displayName }));
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Pick at least one person.');
    expect(create).not.toHaveBeenCalled();
  });
});

/*
 * The reconciliation guards. Nothing downstream re-checks these: the server takes the participant
 * values it is given, so a split that does not add up is simply wrong from then on.
 */
describe('custom splits have to add up', () => {
  it('says by how much an exact split is off, and does not send it', async () => {
    const user = await open();
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Split method'), 'EXACT');
    await user.type(screen.getByLabelText('Amount for Alice'), '40');
    await user.type(screen.getByLabelText('Amount for Bob'), '30');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('$90.00');
    expect(screen.getByRole('alert')).toHaveTextContent('$70.00');
    expect(create).not.toHaveBeenCalled();
  });

  it('sends an exact split that reconciles, in cents', async () => {
    const user = await open();
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Split method'), 'EXACT');
    await user.type(screen.getByLabelText('Amount for Alice'), '60');
    await user.type(screen.getByLabelText('Amount for Bob'), '30');
    await submit(user);
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![1]).toMatchObject({
      amountCents: 9_000,
      splitMethod: 'EXACT',
      participants: [
        { userId: 'a', value: 6_000 },
        { userId: 'b', value: 3_000 },
      ],
    });
  });

  it('holds percentages to 100 and reports the shortfall', async () => {
    const user = await open();
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Split method'), 'PERCENT');
    await user.type(screen.getByLabelText('Percent for Alice'), '60');
    await user.type(screen.getByLabelText('Percent for Bob'), '30');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('90.00%');
    expect(create).not.toHaveBeenCalled();
  });

  it('sends percentages as basis points once they reach 100', async () => {
    const user = await open();
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Split method'), 'PERCENT');
    await user.type(screen.getByLabelText('Percent for Alice'), '62.5');
    await user.type(screen.getByLabelText('Percent for Bob'), '37.5');
    await submit(user);
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![1]).toMatchObject({
      participants: [
        { userId: 'a', value: 6_250 },
        { userId: 'b', value: 3_750 },
      ],
    });
  });

  // Shares are a weighting, so they need no total, but a fractional or zero weight is meaningless.
  it('rejects a share weight that is not a positive whole number', async () => {
    const user = await open();
    await fillBasics(user);
    await user.selectOptions(screen.getByLabelText('Split method'), 'SHARES');
    await user.type(screen.getByLabelText('Shares for Alice'), '1.5');
    await user.type(screen.getByLabelText('Shares for Bob'), '1');
    await submit(user);
    expect(screen.getByRole('alert')).toHaveTextContent('Check the values for each person.');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('editing an expense someone already saved', () => {
  const EXACT = expense({
    splitMethod: 'EXACT',
    splits: [
      { userId: 'a', owedCents: 6_000, inputValue: 6_000 },
      { userId: 'b', owedCents: 3_000, inputValue: 3_000 },
    ],
  });

  /*
   * Prefilled from what the payer typed, not from what the server computed. If this reversed the
   * encoding wrongly, opening an expense and pressing save would quietly rewrite the split.
   */
  it('prefills the amounts the payer originally entered', async () => {
    await open({ editing: EXACT });
    expect(screen.getByLabelText('Amount for Alice')).toHaveValue('60.00');
    expect(screen.getByLabelText('Amount for Bob')).toHaveValue('30.00');
  });

  it('sends the version it was based on, so a stale edit can be caught', async () => {
    const user = await open({ editing: EXACT });
    await submit(user);
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0]![2]).toMatchObject({ expectedVersion: 4 });
  });

  it('a create has no version to be based on', async () => {
    const user = await open();
    await fillBasics(user);
    await submit(user);
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![1]).not.toHaveProperty('expectedVersion');
  });

  // A payer who has since been removed cannot stay selected, or the edit re-sends a stranger.
  it('falls back to a real member when the payer is gone', async () => {
    const user = await open({ editing: expense({ payerId: 'ghost' }) });
    await submit(user);
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0]![2]).toMatchObject({ payerId: 'a' });
  });
});

/*
 * The offline path. `clientId` is minted before the request precisely so the queued copy carries
 * the same one: the server recognises the retry as the expense it may already have written, and a
 * save that timed out on a train does not become two dinners.
 */
describe('when the write cannot leave the device', () => {
  it('keeps the entered expense when browser storage rejects the queued write', async () => {
    offline.value = true;
    create.mockRejectedValue(new Error('offline'));
    enqueue.mockReturnValue(false);
    const user = await open();
    await fillBasics(user);
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not keep this change on this device.');
    expect(screen.getByRole('textbox', { name: 'What the expense was for' })).toHaveValue('Dinner');
    expect(onQueued).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('queues a new expense under the id the failed attempt used', async () => {
    offline.value = true;
    create.mockRejectedValue(new Error('offline'));
    const user = await open();
    await fillBasics(user);
    await submit(user);
    await waitFor(() => expect(enqueue).toHaveBeenCalled());
    expect(enqueue.mock.calls[0]![0]).toMatchObject({
      clientId: 'cid-1',
      kind: 'expense',
      groupId: 'g1',
      payload: { clientId: 'cid-1', amountCents: 9_000 },
    });
    expect(onQueued).toHaveBeenCalledWith('Dinner');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('queues an edit as an edit, against the row it edits', async () => {
    offline.value = true;
    update.mockRejectedValue(new Error('offline'));
    const user = await open({ editing: expense() });
    await submit(user);
    await waitFor(() => expect(enqueue).toHaveBeenCalled());
    expect(enqueue.mock.calls[0]![0]).toMatchObject({ kind: 'edit', expenseId: 'e1' });
  });

  // A failure that is not the network is the server saying no. Queueing it would retry something
  // that will be refused again, so it is reported instead.
  it('retains all fields after a rejected save and permits retry', async () => {
    create.mockRejectedValueOnce(new Error('Try again.')).mockResolvedValueOnce(expense());
    const user = await open();
    await fillBasics(user);
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again.');
    expect(screen.getByLabelText('Amount')).toHaveValue('90.00');
    expect(screen.getByLabelText('What the expense was for')).toHaveValue('Dinner');
    await submit(user);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(create.mock.calls[1]![1]).toMatchObject({ description: 'Dinner', amountCents: 9000 });
  });

  it('reports a rejection rather than queueing it', async () => {
    create.mockRejectedValue(new Error('That description is too long.'));
    const user = await open();
    await fillBasics(user);
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('That description is too long.');
    expect(enqueue).not.toHaveBeenCalled();
  });
});
