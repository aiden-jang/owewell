import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { FrontingInsight } from './FrontingInsight';

it('reports the payer of a single bill without suggesting who should pay next', () => {
  const balances = [
    { userId: 'a', displayName: 'Alex', paidCents: 12000, owedCents: 6000, netCents: 6000 },
    { userId: 'b', displayName: 'Sam', paidCents: 0, owedCents: 6000, netCents: -6000 },
  ];
  render(<FrontingInsight balances={balances} expenseCount={1} />);
  expect(screen.getByText('Alex has covered 100% so far')).toBeVisible();
  expect(screen.queryByText(/grab the next one/)).not.toBeInTheDocument();
});
