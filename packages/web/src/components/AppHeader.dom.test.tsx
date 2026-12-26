import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AppHeader } from './AppHeader';

const logout = vi.fn();
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { displayName: 'Alex' },
    accountUrl: 'https://example.test/account',
    logout,
  }),
}));

it('connects group pages, the calculator, and the account controls', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/groups/weekend?view=balances']}>
      <AppHeader />
    </MemoryRouter>,
  );
  const tabs = screen.getByRole('link', { name: 'Your tabs' });
  const split = screen.getByRole('link', { name: 'Split a bill' });
  expect(tabs).toHaveAttribute('aria-current', 'location');
  await user.click(split);
  expect(split).toHaveAttribute('aria-current', 'page');
  expect(tabs).not.toHaveAttribute('aria-current');
  await user.click(tabs);
  expect(tabs).toHaveAttribute('aria-current', 'page');
  expect(split).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('link', { name: 'Alex account' })).toHaveAttribute(
    'href',
    'https://example.test/account',
  );
  await user.click(screen.getByRole('button', { name: 'Log out' }));
  expect(logout).toHaveBeenCalledTimes(1);
});
