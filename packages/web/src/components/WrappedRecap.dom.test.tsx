import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense } from '@owewell/core';
import { buildGroupRecap } from '../lib/groupRecap';
import type { Settlement } from '../lib/settlements';
import { WrappedRecap } from './WrappedRecap';

/**
 * The settled tab.
 *
 * Composed into a block of text meant to be pasted into a group chat, so what it says — and that it
 * survives somebody dismissing the share sheet — matters more than how it looks.
 */

const toastStub = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
vi.mock('./Toast', () => ({ useToast: () => toastStub }));

function expense(id: string, description: string, amountCents: number, date: string): Expense {
  return {
    id,
    description,
    amountCents,
    date,
    createdAt: date,
    category: 'food',
    payerId: 'a',
    splitMethod: 'EQUAL',
    splits: [],
    version: 1,
    note: 'Private note',
  };
}
const EXPENSES = [
  expense('e1', 'Dinner at Nopa', 8000, '2026-08-09T00:00:00.000Z'),
  expense('e2', 'Private breakfast', 2400, '2026-08-10T00:00:00.000Z'),
];
const VIEWER = { userId: 'a', displayName: 'Avery', owedCents: 2499, paidCents: 8000, netCents: 0 };
const SETTLEMENTS: Settlement[] = [
  {
    id: 's1',
    fromUserId: 'b',
    toUserId: 'a',
    amountCents: 4_000,
    method: 'venmo',
    createdAt: '2026-08-11T12:00:00.000Z',
  },
];

/*
 * Patch the share paths by property rather than replacing `navigator`: userEvent installs its own
 * clipboard stub during setup, and swapping the object breaks every click in the file.
 */
const patched: string[] = [];
function stubNavigator(props: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(props)) {
    patched.push(key);
    Object.defineProperty(navigator, key, { value, configurable: true, writable: true });
  }
}

function renderRecap(over: Record<string, unknown> = {}): void {
  render(
    <WrappedRecap
      groupName="Tahoe"
      expenses={EXPENSES}
      viewer={VIEWER}
      recap={buildGroupRecap(EXPENSES, SETTLEMENTS)}
      settlements={SETTLEMENTS}
      memberCount={3}
      {...over}
    />,
  );
}

function open(over: Record<string, unknown> = {}) {
  renderRecap(over);
  return userEvent.setup();
}

const previewButton = () => screen.getByRole('button', { name: 'Preview shared recap' });
const shareButton = () =>
  screen.getByRole('button', { name: /Share recap|Recap shared|Recap copied|Opening…/ });

beforeEach(() => {
  toastStub.error.mockReset();
});

afterEach(() => {
  for (const key of patched.splice(0)) Reflect.deleteProperty(navigator, key);
});

describe('what it says', () => {
  it('shows the original share even when the viewer has no outstanding balance', () => {
    renderRecap();
    expect(screen.getByRole('heading', { name: 'All settled.' })).toBeInTheDocument();
    expect(screen.getByText('Tahoe')).toBeInTheDocument();
    expect(screen.getByText('3 people')).toBeInTheDocument();
    expect(screen.getByText('Total spent').parentElement).toHaveTextContent('$104.00');
    expect(screen.getByText('Dinner at Nopa')).toBeInTheDocument();
    expect(screen.getByText('$80.00')).toBeInTheDocument();
    expect(screen.getByText('Food & Drink')).toBeInTheDocument();
    expect(screen.getByText('2 expenses')).toBeInTheDocument();
    expect(screen.getByText('$24.99')).toBeInTheDocument();
    expect(screen.getByText(/3 days/)).toBeInTheDocument();
  });

  it('keeps the personal row out of the recap if the viewer is missing', () => {
    renderRecap({ viewer: undefined, memberCount: 1, settlements: [] });
    expect(screen.queryByText('Your share')).not.toBeInTheDocument();
    expect(screen.getByText('1 person')).toBeInTheDocument();
    expect(screen.getByText(/0 payments recorded/)).toBeInTheDocument();
  });
});

describe('sharing it', () => {
  it('lets the viewer inspect and dismiss the message without sharing or copying', async () => {
    const user = open();
    const share = vi.fn();
    const writeText = vi.fn();
    stubNavigator({ share, clipboard: { writeText } });
    expect(previewButton()).toHaveAttribute('aria-expanded', 'false');
    await user.click(previewButton());
    const preview = screen.getByRole('region', { name: 'Recap preview' });
    expect(preview).toHaveTextContent('Tahoe is all settled');
    expect(preview).not.toHaveTextContent(/Avery|24.99|Private/);
    await user.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(preview).not.toBeVisible();
    expect(preview).toBeEmptyDOMElement();
    expect(share).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });

  it('composes a recap that reads on its own, and says nothing about individual balances', async () => {
    const user = open();
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share });
    await user.click(previewButton());
    await user.click(shareButton());

    const { text } = share.mock.calls[0]![0];
    expect(screen.getByText(/Tahoe is all settled/).textContent).toBe(text);
    expect(text).not.toMatch(/Avery|24.99|Private/);
    expect(text).toContain('Tahoe is all settled');
    expect(text).toContain('$104.00 split across 3 people');
    expect(text).toContain('1 payment recorded');
    expect(text).toContain('Biggest expense · Dinner at Nopa ($80.00)');
    expect(text).toContain('Top category · 🍽️ Food & Drink ($104.00)');
    expect(text).not.toMatch(/owes|is owed/);
  });

  it('pluralises the payment count', async () => {
    const user = open({ settlements: [...SETTLEMENTS, { ...SETTLEMENTS[0]!, id: 's2' }] });
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share });
    await user.click(previewButton());
    await user.click(shareButton());
    expect(share.mock.calls[0]![0].text).toContain('2 payments recorded');
  });

  it('confirms it went', async () => {
    const user = open();
    stubNavigator({ share: vi.fn().mockResolvedValue(undefined) });
    await user.click(previewButton());
    await user.click(shareButton());
    await waitFor(() => expect(shareButton()).toHaveTextContent('Recap shared'));
  });

  // Dismissing the OS share sheet is a decision, not a failure.
  it('goes quiet when the share sheet is dismissed', async () => {
    const user = open();
    const writeText = vi.fn();
    stubNavigator({
      share: vi.fn().mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' })),
      clipboard: { writeText },
    });
    await user.click(previewButton());
    await user.click(shareButton());
    await waitFor(() => expect(shareButton()).toHaveTextContent('Share recap'));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to the clipboard where there is no share sheet', async () => {
    const user = open();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share: undefined, clipboard: { writeText } });
    await user.click(previewButton());
    await user.click(shareButton());
    await waitFor(() => expect(shareButton()).toHaveTextContent('Recap copied'));
    expect(writeText.mock.calls[0]![0]).toContain('Tahoe is all settled');
  });

  it('says so when neither works', async () => {
    const user = open();
    stubNavigator({
      share: undefined,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    await user.click(previewButton());
    await user.click(shareButton());
    await waitFor(() => expect(toastStub.error).toHaveBeenCalledWith('Could not share the settled recap.'));
  });
});
