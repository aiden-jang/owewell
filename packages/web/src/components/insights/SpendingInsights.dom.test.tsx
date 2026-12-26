import type { Balance, Expense, GroupDetail } from '@owewell/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SpendingInsights } from './SpendingInsights';

const group: GroupDetail = {
  id: 'group',
  name: 'House expenses',
  createdById: 'a',
  createdAt: '2026-01-01',
  archived: false,
  members: [],
};
const balances: Balance[] = [
  { userId: 'a', displayName: 'June', paidCents: 1200, owedCents: 600, netCents: 200 },
  { userId: 'b', displayName: 'Rose', paidCents: 1000, owedCents: 1600, netCents: -200 },
];
const bill: Expense = {
  id: '1',
  description: 'Dinner',
  amountCents: 1200,
  payerId: 'a',
  splitMethod: 'EQUAL',
  category: 'food',
  createdAt: '2026-05-05T12:00:00.000Z',
  date: '2026-01-01T00:00:00.000Z',
  note: null,
  version: 1,
  splits: [
    { userId: 'a', owedCents: 600 },
    { userId: 'b', owedCents: 600 },
  ],
};
const items = [
  bill,
  ...[500, 200, 300].map((amountCents, i) => ({
    ...bill,
    id: 'ride-' + i,
    description: 'Ride ' + i,
    date: '2026-01-0' + (2 + i) + 'T00:00:00.000Z',
    amountCents,
    payerId: 'b',
    category: null,
    splits: [{ userId: 'b', owedCents: amountCents }],
  })),
];

function show(tab: string, expenses = items) {
  return render(
    <MemoryRouter initialEntries={['/groups/group?view=spending&tab=' + tab]}>
      <SpendingInsights group={group} balances={balances} expenses={expenses} viewerId="a" pendingCount={1} />
    </MemoryRouter>,
  );
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Group spending', () => {
  it('keeps queued changes separate from an empty confirmed ledger', () => {
    show('overview', []);
    expect(screen.getByRole('status')).toHaveTextContent('waiting to sync');
    expect(screen.getByText('No expenses yet')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to activity' })).toHaveAttribute('href', '/groups/group');
  });
  it('pages through calendar days, limits receipts to a chosen date and resets the day filter', () => {
    show('overview');
    press('Earlier days');
    press('$12.00 Thu 1');
    expect(screen.getByText('1 expense · $12.00')).toBeVisible();
    expect(screen.queryByText('Ride 0')).toBeNull();
    press('All days');
    expect(screen.getByText('Ride 0')).toBeVisible();
    press('Later days');
    expect(screen.getByRole('button', { name: 'Later days' })).toBeDisabled();
  });
  it('filters legacy expenses into Other, clears the filter and expands a receipt', () => {
    show('category');
    press(/^Other/);
    expect(screen.getByText('3 expenses · $10.00')).toBeVisible();
    expect(screen.queryByText('Dinner')).toBeNull();
    press('All categories');
    press(/^Dinner/);
    expect(screen.getByText('Your share')).toHaveTextContent('$6.00');
  });
  it('sorts by share without changing the selected payer and opens their receipts', () => {
    show('people');
    press('Share');
    const people = screen.getAllByRole('button', { name: /, paid / });
    expect(people[0]).toHaveAccessibleName('Rose, paid $10.00, share $16.00');
    expect(screen.getByRole('heading', { name: 'You paid' })).toBeVisible();
    press(/^Rose, paid/);
    expect(screen.getByText('3 expenses · $10.00')).toBeVisible();
    expect(screen.queryByText('Dinner')).toBeNull();
  });
  it('uses the recorded net after partial payments when switching to shares', () => {
    show('mine');
    expect(screen.getByText('$12.00', { selector: '.sr-only' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dinner You paid $12.00' })).toBeVisible();
    press('My share');
    expect(screen.getByText('$6.00', { selector: '.sr-only' })).toBeInTheDocument();
    expect(screen.getByText('$2.00')).toBeVisible();
    expect(screen.getByText(/net payments received/)).toHaveTextContent('− $4.00');
    expect(
      within(screen.getByRole('region', { name: 'Your shares by day' })).getByRole('button', {
        name: 'Dinner Your share $6.00',
      }),
    ).toBeVisible();
  });
  it('keeps split receipts and tax credits separate from each participant’s share', () => {
    const itemized: Expense = {
      ...bill,
      splitMethod: 'ITEMIZED',
      taxCents: 100,
      tipCents: 100,
      items: [
        { name: 'Soup', amountCents: 250, payerId: 'a', participantIds: ['a', 'b'] },
        { name: 'Salad', amountCents: 750, payerId: 'b', participantIds: ['a', 'b'] },
      ],
    };
    show('mine', [itemized]);
    expect(screen.getByText('$3.00', { selector: '.sr-only' })).toBeInTheDocument();
    press('Dinner You paid $3.00');
    expect(screen.getByText('Paid by')).toHaveTextContent('You & Rose');
    press('My share');
    expect(screen.getByText('$6.00', { selector: '.sr-only' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dinner Your share $6.00' })).toBeVisible();
  });
});
