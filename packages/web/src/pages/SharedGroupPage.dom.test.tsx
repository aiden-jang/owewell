import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SharedGroupSummary } from '@owewell/core';
import { ApiError } from '../lib/api';
import { SharedGroupPage } from './SharedGroupPage';

/**
 * The page a non-user lands on, driven. Its rules fail quietly and look like something else: a dead
 * link and a bad connection must get different screens, a seat claim must survive the round trip
 * through sign-in, and a member must not be able to claim a second seat.
 */

const NAMES = ['Alice', 'Bob', 'Cara'];

function summary(over: Partial<SharedGroupSummary> = {}): SharedGroupSummary {
  return {
    groupId: 'g1',
    groupName: 'Tahoe cabin',
    memberCount: 3,
    totalSpentCents: 9_000,
    perPersonCents: 3_000,
    totalSettledCents: 0,
    members: [
      { userId: 'u1', displayName: NAMES[0]!, netCents: 6_000, isPlaceholder: false },
      { userId: 'u2', displayName: NAMES[1]!, netCents: -3_000, isPlaceholder: true },
      { userId: 'u3', displayName: NAMES[2]!, netCents: -3_000, isPlaceholder: true },
    ],
    suggested: [{ fromName: NAMES[1]!, toName: NAMES[0]!, amountCents: 3_000 }],
    breakdown: [{ category: 'food', cents: 9_000 }],
    ...over,
  };
}

const sharedSummary = vi.fn<() => Promise<SharedGroupSummary>>();
const claimSeat = vi.fn<(token: string, personId: string) => Promise<{ groupId: string }>>();
vi.mock('../lib/groups', () => ({
  groupsApi: {
    sharedSummary: () => sharedSummary(),
    claimSeat: (token: string, personId: string) => claimSeat(token, personId),
  },
}));

// Created once, not per render: the page holds `claimSeat` in a useCallback keyed on these, and a
// fresh object each render would re-fire the effect that depends on it.
const toastStub = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
vi.mock('../components/Toast', () => ({ useToast: () => toastStub }));

const login = vi.fn();
let currentUser: { id: string; email: string; displayName: string } | null = null;
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: currentUser, login }) }));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual<typeof import('react-router-dom')>('react-router-dom')),
  useNavigate: () => navigate,
}));

async function open(entry = '/s/tok') {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/s/:token" element={<SharedGroupPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return user;
}

// Scoped to the roster: a name appears in the who-owes-who list too, and only the roster has seats.
const roster = () => within(screen.getByRole('region', { name: 'Find your name' }));
const rowFor = (name: string) => roster().getByText(name).closest('li')!;

beforeEach(() => {
  currentUser = null;
  for (const fn of [sharedSummary, claimSeat, login, navigate, toastStub.error]) fn.mockReset();
  sharedSummary.mockResolvedValue(summary());
  claimSeat.mockResolvedValue({ groupId: 'g1' });
});

describe('loading the tab', () => {
  it('ignores a late summary from the previous shared link', async () => {
    let finish!: (value: SharedGroupSummary) => void;
    sharedSummary.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    sharedSummary.mockResolvedValue(summary({ groupName: 'Second tab' }));
    render(
      <MemoryRouter initialEntries={['/s/first']}>
        <Link to="/s/second">Second link</Link>
        <Routes>
          <Route path="/s/:token" element={<SharedGroupPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(sharedSummary).toHaveBeenCalledOnce());
    await userEvent.click(screen.getByRole('link', { name: 'Second link' }));
    await screen.findByRole('heading', { name: 'Second tab' });
    await act(async () => finish(summary({ groupName: 'Stale first tab' })));
    expect(screen.getByRole('heading', { name: 'Second tab' })).toBeVisible();
    expect(screen.queryByText('Stale first tab')).not.toBeInTheDocument();
  });

  it('does not open a previous group when its seat claim completes after navigation', async () => {
    currentUser = { id: 'u9', email: 'a@x.com', displayName: 'Aiden' };
    let finish!: (value: { groupId: string }) => void;
    claimSeat.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(
      <MemoryRouter initialEntries={['/s/first']}>
        <Link to="/s/second">Second link</Link>
        <Routes>
          <Route path="/s/:token" element={<SharedGroupPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Tahoe cabin');
    await userEvent.click(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ }));
    sharedSummary.mockResolvedValue(summary({ groupName: 'Second tab' }));
    await userEvent.click(screen.getByRole('link', { name: 'Second link' }));
    await screen.findByRole('heading', { name: 'Second tab' });
    await act(async () => finish({ groupId: 'previous-group' }));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Second tab' })).toBeVisible();
  });

  it('shows a shape while it waits, then the group', async () => {
    await open();
    expect(screen.getByLabelText('Loading the tab')).toBeInTheDocument();
    expect(await screen.findByText('Tahoe cabin')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Total spent' })).toHaveTextContent('$90.00');
  });

  it('shows a complete receipt and single-category spend without offering a chart switch', async () => {
    await open();
    const receipt = await screen.findByRole('complementary', { name: 'Total spent' });
    expect(receipt).toHaveTextContent('$30.00 per person on average');
    const payments = screen.getByText('Suggested payments');
    expect(payments.closest('details')).not.toHaveAttribute('open');
    await userEvent.click(payments);
    expect(screen.getByText('Bob pays Alice')).toBeVisible();
    const spending = screen.getByRole('region', { name: 'Where it went' });
    expect(spending).toHaveTextContent('Food & Drink');
    expect(spending).toHaveTextContent('$90.00');
    expect(within(spending).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/sign in before joining/)).toBeVisible();
  });

  it('keeps the category switch keyboard accessible for a split across categories', async () => {
    sharedSummary.mockResolvedValue(
      summary({
        breakdown: [
          { category: 'food', cents: 7_500 },
          { category: 'transport', cents: 1_500 },
        ],
      }),
    );
    const user = await open();
    const chart = await screen.findByRole('button', { name: /donut/i });
    expect(chart).toHaveAttribute('aria-pressed', 'true');
    const food = screen.getByRole('button', { name: /Food & Drink/ });
    food.focus();
    await user.keyboard('{Enter}');
    expect(food).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('83% of total')).toBeVisible();
    expect(sharedSummary).toHaveBeenCalledOnce();
    expect(claimSeat).not.toHaveBeenCalled();
    expect(screen.queryByText(/Your share|Recent expenses|Bill total/)).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(food).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: /bars/i }));
    expect(screen.getByText('$75.00')).toBeVisible();
    expect(screen.queryByRole('img', { name: 'Spending by category' })).not.toBeInTheDocument();
    chart.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('img', { name: 'Spending by category' })).toBeVisible();
  });

  it('keeps a new tab free of settlement labels and category charts', async () => {
    sharedSummary.mockResolvedValue(
      summary({
        totalSpentCents: 0,
        perPersonCents: 0,
        suggested: [],
        breakdown: [],
        members: summary().members.map((m) => ({ ...m, netCents: 0 })),
      }),
    );
    await open();
    expect(await screen.findByText('No expenses yet.')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Where it went' })).not.toBeInTheDocument();
    expect(roster().queryByText(/settled up/i)).not.toBeInTheDocument();
    expect(within(rowFor('Bob')).getByRole('button', { name: 'This is me (Bob)' })).toBeEnabled();
  });

  it('shows full names and large amounts on the receipt and in the claim control', async () => {
    const name = 'Alexandra'.repeat(8);
    const amount = 123_456_789_012;
    sharedSummary.mockResolvedValue(
      summary({
        groupName: name,
        totalSpentCents: amount,
        perPersonCents: amount / 2,
        memberCount: 2,
        members: [
          { userId: 'u1', displayName: 'Alice', netCents: amount / 2, isPlaceholder: false },
          { userId: 'u2', displayName: name, netCents: -amount / 2, isPlaceholder: true },
        ],
        suggested: [{ fromName: name, toName: 'Alice', amountCents: amount / 2 }],
        breakdown: [{ category: 'food', cents: amount }],
      }),
    );
    await open();
    const receipt = await screen.findByRole('complementary', { name: 'Total spent' });
    expect(receipt).toHaveTextContent('$1,234,567,890.12');
    await userEvent.click(screen.getByText('Suggested payments'));
    expect(screen.getByText(name + ' pays Alice')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name })).toBeVisible();
    const member = rowFor(name);
    expect(member).toHaveTextContent('$617,283,945.06');
    expect(within(member).getByRole('button', { name: 'This is me (' + name + ')' })).toBeEnabled();
  });

  it('shows the recorded total on a settled tab', async () => {
    sharedSummary.mockResolvedValue(
      summary({
        suggested: [],
        totalSettledCents: 6_000,
        members: summary().members.map((m) => ({ ...m, netCents: 0 })),
      }),
    );
    await open();
    const receipt = await screen.findByRole('complementary', { name: 'Total spent' });
    expect(receipt).toHaveTextContent('Settled so far $60.00');
    expect(screen.queryByText('Suggested payments')).not.toBeInTheDocument();
    expect(receipt).toHaveTextContent('All settled up.');
    expect(within(rowFor('Bob')).getByText(/settled up/i)).toBeVisible();
  });

  /*
   * The distinction that matters. A 404 or 403 means the link really is dead; anything else means
   * the request did not arrive, and saying "this link isn't valid" to someone who was legitimately
   * invited sends them back to the person who invited them for no reason.
   */
  it.each([404, 403])('calls a %i a dead link', async (status) => {
    sharedSummary.mockRejectedValue(new ApiError(status, 'nope'));
    await open();
    expect(await screen.findByText(/This link isn.t valid/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
  });

  it.each([[new ApiError(500, 'boom')], [new TypeError('Failed to fetch')]])(
    'treats %s as transient and offers a retry',
    async (err) => {
      sharedSummary.mockRejectedValue(err);
      await open();
      expect(await screen.findByText(/Couldn.t load this tab/)).toBeInTheDocument();
      expect(screen.queryByText(/isn.t valid/)).not.toBeInTheDocument();
    },
  );

  it('actually retries when asked', async () => {
    sharedSummary.mockRejectedValueOnce(new ApiError(500, 'boom'));
    const user = await open();
    await user.click(await screen.findByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Tahoe cabin')).toBeInTheDocument();
  });
});

describe('claiming a seat', () => {
  it('offers a seat only where nobody has claimed one', async () => {
    await open();
    await screen.findByText('Tahoe cabin');
    expect(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ })).toBeInTheDocument();
    expect(within(rowFor('Alice')).queryByRole('button', { name: /^This is me \(/ })).not.toBeInTheDocument();
  });

  /*
   * Signed out, the seat id has to survive a full-page redirect to the auth service and back, so it
   * goes in the return URL. Keeping it in memory would lose it the moment the browser navigates.
   */
  it('sends a signed-out visitor to sign in, carrying the seat with them', async () => {
    const user = await open();
    await screen.findByText('Tahoe cabin');
    await user.click(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ }));
    expect(login).toHaveBeenCalledWith(expect.stringContaining('/s/tok?claim=u2'));
    expect(claimSeat).not.toHaveBeenCalled();
  });

  it('claims it outright when already signed in, and opens the group', async () => {
    currentUser = { id: 'u9', email: 'a@x.com', displayName: 'Aiden' };
    const user = await open();
    await screen.findByText('Tahoe cabin');
    await user.click(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ }));
    await waitFor(() => expect(claimSeat).toHaveBeenCalledWith('tok', 'u2'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/groups/g1'));
  });

  it('refreshes the roster when a name was claimed by someone else', async () => {
    currentUser = { id: 'u9', email: 'a@x.com', displayName: 'Aiden' };
    claimSeat.mockRejectedValue(new ApiError(409, 'That seat already belongs to an account.'));
    const user = await open();
    await screen.findByText('Tahoe cabin');
    sharedSummary.mockResolvedValue(
      summary({ members: summary().members.map((member) => ({ ...member, isPlaceholder: false })) }),
    );
    await user.click(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ }));
    await waitFor(() => expect(sharedSummary).toHaveBeenCalledTimes(2));
    await screen.findByText('Viewing only. Ask a member to add you to edit this group.');
    expect(screen.queryByRole('button', { name: /^This is me \(/ })).not.toBeInTheDocument();
  });

  it('says why it failed and leaves the seat claimable', async () => {
    currentUser = { id: 'u9', email: 'a@x.com', displayName: 'Aiden' };
    claimSeat.mockRejectedValue(new Error('That spot is taken.'));
    const user = await open();
    await screen.findByText('Tahoe cabin');
    await user.click(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ }));
    await waitFor(() => expect(toastStub.error).toHaveBeenCalledWith('That spot is taken.'));
    expect(navigate).not.toHaveBeenCalled();
    expect(within(rowFor('Bob')).getByRole('button', { name: /^This is me \(/ })).toBeEnabled();
  });

  // Somebody already in the group has nothing to claim; they get a way in instead.
  it('offers a member the group rather than a seat', async () => {
    currentUser = { id: 'u1', email: 'a@x.com', displayName: 'Alice' };
    await open();
    await screen.findByText('Tahoe cabin');
    expect(screen.queryByRole('button', { name: /^This is me \(/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open in owewell/ })).toBeInTheDocument();
  });
});

describe('coming back from sign-in with ?claim=', () => {
  it('asks the returning viewer to choose their spot before claiming it', async () => {
    currentUser = { id: 'u9', email: 'a@x.com', displayName: 'Aiden' };
    const user = await open('/s/tok?claim=u2');
    await screen.findByText(/review the names and balances/i);
    expect(claimSeat).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'This is me (Bob)' }));
    await waitFor(() => expect(claimSeat).toHaveBeenCalledWith('tok', 'u2'));
    expect(claimSeat).toHaveBeenCalledTimes(1);
  });

  /*
   * The one that would corrupt data rather than merely annoy. A member returning with a stale
   * ?claim= must not merge a second seat into the group they are already in.
   */
  it('takes an existing member straight in instead of claiming again', async () => {
    currentUser = { id: 'u1', email: 'a@x.com', displayName: 'Alice' };
    await open('/s/tok?claim=u2');
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/groups/g1', { replace: true }));
    expect(claimSeat).not.toHaveBeenCalled();
  });
});
