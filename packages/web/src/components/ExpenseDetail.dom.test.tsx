import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { type Expense, type GroupMember } from '@owewell/core';
import { ExpenseDetail } from './ExpenseDetail';
import { ExpenseEditorSheets } from './ExpenseEditorSheets';

/**
 * The sheet behind an expense row.
 *
 * Everything you can do to an expense now lives in here, so the two things worth pinning down are that
 * the numbers it shows are the stored ones rather than a recomputation, and that a locked ledger really
 * does withhold edit and delete. The second is a permission, and a permission that only holds in the
 * component you remembered to check is not one.
 */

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

const MEMBERS = [member('u1', 'Alice'), member('u2', 'Bob'), member('u3', 'Cleo'), member('u4', 'Dev')];

const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1',
  description: 'Dinner',
  amountCents: 9_000,
  payerId: 'u1',
  splitMethod: 'EQUAL',
  category: 'food',
  createdAt: '2026-08-11T18:00:00.000Z',
  date: '2026-08-11T18:00:00.000Z',
  note: null,
  version: 1,
  splits: [
    { userId: 'u1', owedCents: 3_000 },
    { userId: 'u2', owedCents: 3_000 },
    { userId: 'u3', owedCents: 3_000 },
  ],
  ...over,
});

const props = {
  members: MEMBERS,
  viewerId: 'u2',
  locked: false,
  archived: false,
  onEdit: vi.fn(),
  onDuplicate: vi.fn(),
  onDelete: vi.fn(),
};

describe('what the sheet says', () => {
  it('leads with the total and the reader’s own share', () => {
    render(<ExpenseDetail {...props} expense={expense()} />);
    const summary = screen.getByRole('region', { name: 'Expense summary' });
    expect(summary).toHaveTextContent('Alice paid $90.00');
    expect(summary).toHaveTextContent('Your share $30.00');
    expect(summary).toHaveTextContent('Food & Drink');
    expect(summary).not.toHaveTextContent('You’re owed');
  });

  it('tells the payer they are the payer instead of asking them for their share', () => {
    render(<ExpenseDetail {...props} viewerId="u1" expense={expense()} />);
    const summary = screen.getByRole('region', { name: 'Expense summary' });
    expect(summary).toHaveTextContent('You paid $90.00');
    expect(summary).toHaveTextContent('Your share $30.00');
    expect(summary).toHaveTextContent('You’re owed $60.00');
  });

  it('shows every share, marked with who paid', () => {
    render(<ExpenseDetail {...props} expense={expense()} />);
    expect(screen.getByRole('heading', { name: 'Split equally · 3 people' })).toBeInTheDocument();
    const shares = within(screen.getByRole('list', { name: 'Every share' }));
    expect(shares.getByText(/Alice/)).toHaveTextContent('Alice · paid');
    expect(shares.getByText('Bob (you)')).toBeInTheDocument();
  });

  /*
   * Shares are shown in the units the payer typed.
   *
   * "2 shares" next to $40 is the answer to why one person owes twice another. Printing only the dollars
   * makes the split look arbitrary, which is the exact argument this sheet exists to end.
   */
  it('prints the weights behind a shares split', () => {
    render(
      <ExpenseDetail
        {...props}
        expense={expense({
          splitMethod: 'SHARES',
          amountCents: 8_000,
          splits: [
            { userId: 'u1', owedCents: 4_000, inputValue: 2 },
            { userId: 'u2', owedCents: 2_000, inputValue: 1 },
            { userId: 'u3', owedCents: 2_000, inputValue: 1 },
          ],
        })}
      />,
    );
    const shares = within(screen.getByRole('list', { name: 'Every share' }));
    expect(shares.getByText(/Alice/)).toHaveTextContent('2 shares');
    expect(shares.getByText('Bob (you)')).toHaveTextContent('1 share');
  });

  it('names a payer who took no share, and stays quiet when the list already said it', () => {
    const { rerender } = render(<ExpenseDetail {...props} expense={expense()} />);
    expect(screen.queryByText(/without taking a share/)).not.toBeInTheDocument();

    rerender(
      <ExpenseDetail
        {...props}
        expense={expense({
          payerId: 'u4',
          splits: [
            { userId: 'u1', owedCents: 3_000 },
            { userId: 'u2', owedCents: 3_000 },
            { userId: 'u3', owedCents: 3_000 },
          ],
        })}
      />,
    );
    expect(screen.getByText(/paid without taking a share/)).toHaveTextContent(
      'Dev paid without taking a share',
    );
  });

  it('shows the note when there is one, and nothing when there is not', () => {
    const { rerender } = render(<ExpenseDetail {...props} expense={expense()} />);
    expect(screen.queryByText(/Mara/)).not.toBeInTheDocument();
    rerender(<ExpenseDetail {...props} expense={expense({ note: "Mara's birthday, she didn't pay" })} />);
    expect(screen.getByText("Mara's birthday, she didn't pay")).toBeInTheDocument();
  });

  it('breaks an itemized receipt back into its lines', () => {
    render(
      <ExpenseDetail
        {...props}
        expense={expense({
          splitMethod: 'ITEMIZED',
          amountCents: 5_500,
          taxCents: 400,
          tipCents: 1_000,
          items: [
            { name: 'Calamari', amountCents: 1_600, participantIds: ['u1'] },
            { name: 'Pasta', amountCents: 2_500, participantIds: ['u1', 'u2', 'u3'] },
          ],
        })}
      />,
    );
    const receipt = within(screen.getByRole('list', { name: 'Receipt lines' }));
    expect(receipt.getByText(/Calamari/)).toHaveTextContent('Alice');
    expect(receipt.getByText(/Pasta/)).toHaveTextContent('shared');
    expect(screen.getByText('Tip')).toBeInTheDocument();
    expect(screen.getByText('$10.00')).toBeInTheDocument();
  });

  it('credits each item payer their portion of the extras and uses the saved shares', () => {
    const receipt = expense({
      splitMethod: 'ITEMIZED',
      amountCents: 12_000,
      taxCents: 800,
      tipCents: 1_200,
      items: [
        { name: 'Pasta', amountCents: 6_800, participantIds: ['u1', 'u2'] },
        { name: 'Salad', amountCents: 3_200, participantIds: ['u1', 'u2'], payerId: 'u2' },
      ],
      splits: [
        { userId: 'u1', owedCents: 6_000 },
        { userId: 'u2', owedCents: 6_000 },
      ],
    });
    const { rerender } = render(<ExpenseDetail {...props} expense={receipt} />);
    const summary = screen.getByRole('region', { name: 'Expense summary' });
    expect(summary).toHaveTextContent('2 people paid $120.00');
    expect(summary).toHaveTextContent('You paid $38.40');
    expect(summary).toHaveTextContent('Your share $60.00');
    expect(summary).toHaveTextContent('You owe $21.60');
    const lines = screen.getByRole('list', { name: 'Receipt lines' });
    expect(lines).toHaveTextContent('Pasta · shared · paid by Alice');
    expect(lines).toHaveTextContent('Salad · shared · paid by you');
    rerender(<ExpenseDetail {...props} viewerId="u1" expense={receipt} />);
    expect(summary).toHaveTextContent('You paid $81.60');
    expect(summary).toHaveTextContent('You’re owed $21.60');
    rerender(<ExpenseDetail {...props} viewerId="u3" expense={receipt} />);
    expect(summary).not.toHaveTextContent(/You paid|Your share|You owe/);
  });

  it('keeps people with the same name distinct and shows the full percentage entered', () => {
    render(
      <ExpenseDetail
        {...props}
        members={[member('u1', 'Bob'), member('u2', 'Bob')]}
        expense={expense({
          splitMethod: 'PERCENT',
          splits: [
            { userId: 'u1', inputValue: 3333, owedCents: 3000 },
            { userId: 'u2', inputValue: 6667, owedCents: 6000 },
          ],
        })}
      />,
    );
    const shares = screen.getByRole('list', { name: 'Every share' });
    expect(shares).toHaveTextContent('Bob (1) · paid · 33.33%');
    expect(shares).toHaveTextContent('Bob (2) (you) · 66.67%');
  });
});

/*
 * The date the payer picked, printed as that date.
 *
 * `date` is a calendar day the API stores at UTC midnight, so formatting it as an instant in local
 * time shows the day before to anyone west of UTC. The suite is pinned to America/New_York (see
 * vitest.config.ts) so this fails if that ever comes back.
 */
describe('the date on it', () => {
  const stored = (day: string): string => new Date(day).toISOString();

  it('prints the day that was picked, not the one local time lands on', () => {
    expect(stored('2026-08-24')).toBe('2026-08-24T00:00:00.000Z');
    render(
      <ExpenseEditorSheets
        group={{
          id: 'g',
          name: 'Weekend away',
          members: MEMBERS,
          createdById: 'u1',
          createdAt: stored('2026-08-01'),
          archived: false,
        }}
        detailExpense={expense({ date: stored('2026-08-24') })}
        pendingEdit
        viewerId={props.viewerId}
        locked={false}
        onDelete={vi.fn()}
        onCloseDetail={vi.fn()}
        onSaved={vi.fn()}
        onQueued={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Dinner' });
    expect(dialog).toHaveFocus();
    expect(dialog).toHaveTextContent('Weekend away · Aug 24, 2026');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Showing the saved expense');
    expect(within(dialog).getByRole('region', { name: 'Expense summary' })).toHaveTextContent(
      'Alice paid $90.00',
    );
  });
});

describe('what you can do from here', () => {
  it('offers duplicate, edit and delete on an open ledger', async () => {
    const user = userEvent.setup();
    const actions = { onEdit: vi.fn(), onDuplicate: vi.fn(), onDelete: vi.fn() };
    render(<ExpenseDetail {...props} {...actions} expense={expense()} />);
    for (const name of ['Delete', 'Duplicate', 'Edit'] as const) {
      await user.tab();
      expect(screen.getByRole('button', { name })).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(actions[`on${name}`]).toHaveBeenCalledOnce();
    }
  });

  it('withholds edit and delete once a payment is recorded, and says why', () => {
    render(<ExpenseDetail {...props} viewerId="u1" locked expense={expense()} />);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    // Duplicating writes a new expense rather than touching this one, so the lock has nothing to say.
    expect(screen.getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    expect(screen.getByText(/locked/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Expense summary' })).not.toHaveTextContent(
      /You owe|You’re owed/,
    );
  });

  it('offers nothing at all in an archived group', () => {
    render(<ExpenseDetail {...props} archived expense={expense()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

/*
 * The other half of moving corrections off the feed row.
 *
 * The row is a list you scan; this is the thing you opened to find out what happened to it. If the
 * sentence is not here it is nowhere, and the edit history becomes invisible rather than tidy.
 */
describe('a correction someone already made', () => {
  it('shows who changed it and what it used to be', () => {
    render(
      <ExpenseDetail
        {...props}
        expense={expense({
          lastEdit: {
            at: '2026-08-11T10:00:00.000Z',
            byId: 'u3',
            fields: ['amount'],
            formerAmountCents: 4_000,
          },
        })}
      />,
    );
    const said = document.body.textContent ?? '';
    expect(said).toMatch(/Cleo/);
    expect(said).toContain('$40.00');
  });

  it('says nothing when nobody has touched it', () => {
    render(<ExpenseDetail {...props} expense={expense()} />);
    expect(document.body.textContent ?? '').not.toMatch(/changed/i);
  });
});

it('names the actual saved odd-cent share without attributing rounding to exact amounts', () => {
  const value = expense({
    amountCents: 100,
    splits: [
      { userId: 'u1', owedCents: 33 },
      { userId: 'u2', owedCents: 34 },
      { userId: 'u3', owedCents: 33 },
    ],
  });
  const { rerender } = render(<ExpenseDetail {...props} expense={value} />);
  expect(screen.getByText(/The total doesn’t divide evenly/)).toHaveTextContent(/one extra cent/);
  const person = props.members.find((member) => member.userId === 'u2')!.displayName;
  expect(screen.getByText(/The total doesn’t divide evenly/)).toHaveTextContent(person);
  rerender(<ExpenseDetail {...props} expense={{ ...value, splitMethod: 'EXACT' }} />);
  expect(screen.queryByText(/The total doesn’t divide evenly/)).not.toBeInTheDocument();
});
