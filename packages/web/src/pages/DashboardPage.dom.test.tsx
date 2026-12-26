import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import type { GroupSummary } from '../lib/groups';
import { DashboardPage } from './DashboardPage';

/**
 * The dashboard, driven rather than eyeballed. Everything here was reported by hand and none of it
 * is visible to a typecheck. It needs a signed-in session in the real app, so verifying it any
 * other way means a human logging in.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function group(over: Partial<GroupSummary> = {}): GroupSummary {
  return {
    id: 'g1',
    name: 'Tahoe trip',
    createdAt: new Date(Date.now() - 30 * DAY).toISOString(),
    archived: false,
    memberCount: 4,
    netCents: 0,
    totalUnsettledCents: 0,
    totalSpentCents: 5000,
    lastActivityAt: new Date(Date.now() - 2 * DAY).toISOString(),
    isOwner: true,
    ...over,
  };
}

const list = vi.fn<() => Promise<GroupSummary[]>>();
const create = vi.fn();

vi.mock('../lib/groups', () => ({
  groupsApi: {
    list: () => list(),
    create: (name: string, clientId: string, ownerId?: string) => create(name, clientId, ownerId),
    // The page calls these per id, not in bulk. Named wrongly, they are undefined at the call site and
    // the failure surfaces as "cannot read properties of undefined (reading 'then')".
    setArchived: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

vi.mock('../components/AppHeader', () => ({ AppHeader: () => null }));

// Context providers the page consumes but this file is not testing. Mocked rather than wired up: the
// point is to drive the dashboard's own behaviour, not to assemble the whole app shell.
//
// These objects are created ONCE, not per render. The page has `useCallback(..., [toast])`, so a hook
// mock that returns a fresh object every render changes the callback's identity every render, which
// refires the effect that calls it, forever. My first attempt did exactly that and the file took ten
// seconds to fail in a way that looked like the page's fault.
const toastStub = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
const confirmStub = vi.fn().mockResolvedValue(true);

vi.mock('../components/Confirm', () => ({ useConfirm: () => confirmStub }));
vi.mock('../components/Toast', () => ({ useToast: () => toastStub }));

async function open(groups: GroupSummary[] = [group()]) {
  list.mockResolvedValue(groups);
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/groups/new1" element={<Link to="/">Your groups</Link>} />
      </Routes>
    </MemoryRouter>,
  );
  // Wait for the first load, so tests never race the skeleton.
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: groups.length ? /^new group$/i : 'Create your first group' }),
    ).toBeInTheDocument(),
  );
  return userEvent.setup();
}

beforeEach(() => {
  sessionStorage.clear();
  list.mockReset();
  create.mockReset();
  toastStub.success.mockClear();
  toastStub.error.mockClear();
  create.mockResolvedValue({
    id: 'new1',
    name: 'Whatever',
    createdAt: new Date().toISOString(),
    members: [{}],
  });
});

describe('creating a group', () => {
  test('closing the sheet never marks an empty name invalid', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));
    const input = screen.getByRole('textbox');
    await user.pointer({ target: screen.getByRole('button', { name: 'Close' }), keys: '[MouseLeft>]' });
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText(/give the group a name/i)).not.toBeInTheDocument();
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^new group$/i })).toHaveFocus();
    expect(create).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /^new group$/i }));
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    expect(screen.queryByText(/give the group a name/i)).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test('an illustrated name suggestion just fills the field and returns focus', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'New group' }));
    const ideas = screen.getByRole('group', { name: 'Group name ideas' });
    expect(ideas).toBeVisible();
    await user.click(within(ideas).getByRole('button', { name: 'Trip' }));
    const field = screen.getByRole('textbox', { name: 'Group name' });
    expect(field).toHaveValue('Trip');
    expect(field).toHaveFocus();
    expect(ideas).not.toBeVisible();
    expect(create).not.toHaveBeenCalled();
    await user.type(field, ' to Seoul');
    await user.click(screen.getByRole('button', { name: 'Create group' }));
    expect(create).toHaveBeenCalledWith('Trip to Seoul', expect.any(String), 'u1');
  });

  test('Create is disabled until the name has something in it', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));

    const submit = screen.getByRole('button', { name: /^create group$/i });
    expect(submit).toBeDisabled();

    await user.type(screen.getByRole('textbox'), 'Ski trip');
    expect(submit).toBeEnabled();
  });

  test('says a name is required instead of doing nothing', async () => {
    // The reported symptom: pressing Create with an empty field looked like the app had frozen.
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));

    const input = screen.getByRole('textbox');
    expect(input).not.toHaveAttribute('aria-invalid', 'true');

    await user.click(input);
    await user.tab();
    expect(screen.queryByText(/give the group a name/i)).not.toBeInTheDocument();
    await user.click(input);
    await user.click(screen.getByRole('heading', { level: 1 }));

    expect(await screen.findByText(/give the group a name/i)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(create).not.toHaveBeenCalled();
  });

  test('closes and clears after a successful create', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));
    await user.type(screen.getByRole('textbox'), 'Ski trip');
    await user.click(screen.getByRole('button', { name: /^create group$/i }));

    await waitFor(() => expect(create).toHaveBeenCalledWith('Ski trip', expect.any(String), 'u1'));
    // Re-opening must not show the previous name still sitting there.
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
    await user.click(await screen.findByRole('link', { name: 'Your groups' }));
    await user.click(await screen.findByRole('button', { name: /^new group$/i }));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  test('keeps the name and sheet in place until creation finishes', async () => {
    const user = await open();
    let finish!: (group: unknown) => void;
    create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await user.click(screen.getByRole('button', { name: /^new group$/i }));
    const name = screen.getByRole('textbox', { name: 'Group name' });
    await user.type(name, 'Weekend away');
    await user.click(screen.getByRole('button', { name: /^create group$/i }));
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    expect(name).toHaveAttribute('readonly');
    await user.keyboard('{Escape}');
    expect(name).toHaveValue('Weekend away');
    finish({
      id: 'new1',
      name: 'Weekend away',
      createdAt: new Date().toISOString(),
      members: [{}],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('Escape closes the form', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));
    await user.type(screen.getByRole('textbox'), 'Half typed{Escape}');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('New and Select are one at a time', () => {
  test('Escape returns focus to New before entering select mode', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: /^new group$/i })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: /select/i }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  // Not the other direction of the interlock: select mode swaps New for Cancel, so there is no
  // way to reach the name field from inside it. useDashboardMode still resets, defensively.
  test('the name field is reachable again after leaving select mode', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /select/i }));
    // Select mode swaps the buttons for Cancel, so getting back to New means leaving it first.
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await user.click(screen.getByRole('button', { name: /new/i }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'New group' })).toBeInTheDocument();
  });

  test('Cancel closes the new-group form and clears its draft', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /new/i }));
    await user.type(screen.getByRole('textbox'), 'Ski trip');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /new/i }));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });
});

describe('the date on each row', () => {
  test('shows when something last happened, not when the group was made', async () => {
    await open([
      group({
        createdAt: new Date(Date.now() - 300 * DAY).toISOString(),
        lastActivityAt: new Date(Date.now() - 2 * DAY).toISOString(),
        totalSpentCents: 5000,
      }),
    ]);
    const row = screen.getByText('Tahoe trip').closest('li')!;
    // Short form, as in the feed: the long one did not fit beside the amount at phone width.
    expect(within(row).getByText(/2d ago/)).toBeInTheDocument();
    // 300 days ago would render as a month name; it must not appear.
    expect(within(row).queryByText(/^in /)).not.toBeInTheDocument();
  });

  test('says "started" for a group with nothing spent yet', async () => {
    // Calling an empty group's creation date "activity" would be a lie.
    await open([group({ totalSpentCents: 0, createdAt: new Date(Date.now() - 3 * DAY).toISOString() })]);
    const row = screen.getByText('Tahoe trip').closest('li')!;
    expect(within(row).getByText(/started 3d ago/)).toBeInTheDocument();
  });

  test('keeps the member count alongside it', async () => {
    await open([group({ memberCount: 1 })]);
    const row = screen.getByText('Tahoe trip').closest('li')!;
    expect(within(row).getByText(/1 person/)).toBeInTheDocument();
  });
});

describe('the overall total and its breakdown', () => {
  test('shows both halves when you are owed in one group and owing in another', async () => {
    await open([
      group({ id: 'a', name: 'Tahoe', netCents: 5_200 }),
      group({ id: 'b', name: 'Flat', netCents: -1_000 }),
    ]);
    expect(screen.getByText('owed to you')).toBeInTheDocument();
    expect(screen.getByText('you owe')).toBeInTheDocument();
  });

  test('drops them when they would only repeat the headline', async () => {
    await open([
      group({ id: 'a', name: 'Tahoe', netCents: 3_000 }),
      group({ id: 'b', name: 'Flat', netCents: 1_200 }),
    ]);
    expect(screen.queryByText('owed to you')).not.toBeInTheDocument();
    expect(screen.queryByText('you owe')).not.toBeInTheDocument();
  });

  // Square overall is the case where the halves say the most: the net hides both of them.
  test('keeps them when you are square but not clear', async () => {
    await open([
      group({ id: 'a', name: 'Tahoe', netCents: 2_500 }),
      group({ id: 'b', name: 'Flat', netCents: -2_500 }),
    ]);
    expect(screen.getByText('owed to you')).toBeInTheDocument();
    expect(screen.getByText('you owe')).toBeInTheDocument();
  });
});

test('equal owed and owing totals explain that groups still need settling', async () => {
  await open([
    group({ id: 'a', name: 'Trip', netCents: 2500, totalUnsettledCents: 2500 }),
    group({ id: 'b', name: 'Flat', netCents: -2500, totalUnsettledCents: 2500 }),
  ]);
  expect(screen.getByText("You're square")).toBeInTheDocument();
  expect(
    screen.getByText('The overall total combines both sides. Each group keeps its own balance.'),
  ).toBeInTheDocument();
  expect(screen.queryByText('All settled')).not.toBeInTheDocument();
  expect(within(screen.getByText('Trip').closest('li')!).getByText('Owed to you')).toBeInTheDocument();
  expect(within(screen.getByText('Flat').closest('li')!).getByText('You owe')).toBeInTheDocument();
});

test('the first-group action opens a labeled name field', async () => {
  const user = await open([]);
  expect(screen.getByRole('heading', { name: 'The calm before the tab.' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: /Your groups/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Overall balance' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^new group$/i })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Create your first group' }));
  expect(screen.getByRole('textbox', { name: 'Group name' })).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Create your first group' })).toHaveFocus();
});

test('the net and group count exclude archived balances even when their rows are visible', async () => {
  const user = await open([
    group({ id: 'a', name: 'Tahoe', netCents: 6052 }),
    group({ id: 'b', name: 'Flat', netCents: -3625 }),
    group({ id: 'c', name: 'Old trip', netCents: -8000, archived: true }),
  ]);
  const overall = screen.getByRole('region', { name: 'Overall balance' });
  expect(overall).toHaveTextContent('You’re owed overall$24.27');
  expect(overall).toHaveTextContent('owed to you$60.52');
  expect(overall).toHaveTextContent('you owe$36.25');
  expect(screen.getByRole('heading', { name: 'Your groups 2' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Archived (1)' }));
  expect(screen.getByRole('link', { name: /Old trip/ })).toHaveTextContent('-$80.00');
  expect(overall).toHaveTextContent('$24.27');
});

test('selection keeps the full name and direction and leaves archived groups navigable', async () => {
  const name = 'WeekendAway'.repeat(6);
  const user = await open([
    group({ id: 'a', name, netCents: -123456789 }),
    group({ id: 'b', name: 'Old trip', archived: true }),
  ]);
  await user.click(screen.getByRole('button', { name: 'Archived (1)' }));
  await user.click(screen.getByRole('button', { name: 'Select' }));
  const row = screen.getByRole('button', { name: /WeekendAway/ });
  expect(row).toHaveTextContent(name);
  expect(row).toHaveTextContent('-$1,234,567.89');
  expect(row).toHaveTextContent('You owe');
  await user.click(row);
  expect(row).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('link', { name: /Old trip/ })).toHaveAttribute('href', '/groups/b');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('link', { name: /WeekendAway/ })).toHaveAttribute('href', '/groups/a');
});

describe('finding groups', () => {
  const sample = () => [
    group({ id: 'a', name: 'Coffee', lastActivityAt: new Date().toISOString() }),
    group({
      id: 'b',
      name: 'Lake trip',
      netCents: 6000,
      lastActivityAt: new Date(Date.now() - 3 * DAY).toISOString(),
    }),
    group({ id: 'c', name: 'The apartment', netCents: -4000 }),
    group({ id: 'd', name: 'Work trip', totalUnsettledCents: 2000 }),
    group({ id: 'e', name: 'Old trip', archived: true, netCents: -8000 }),
  ];
  const names = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'));
  const button = (name: string) => screen.getByRole('button', { name });

  test('puts personal balances first and sorts within each section by last activity', async () => {
    await open(sample());
    expect(names()).toEqual(['/groups/c', '/groups/b', '/groups/a', '/groups/d']);
    const others = screen.getByRole('link', { name: /Work trip/ });
    expect(others).toHaveTextContent("you're square");
    expect(others).toHaveTextContent('$20.00 unsettled');
  });

  test('combines direction and name without filtering the overall balance', async () => {
    const user = await open(sample());
    const overall = screen.getByRole('region', { name: 'Overall balance' });
    const search = screen.getByRole('searchbox', { name: 'Search groups' });
    await user.type(search, ' TRIP ');
    expect(names()).toEqual(['/groups/b', '/groups/d']);
    await user.click(button('Archived (1)'));
    expect(names()).toEqual(['/groups/b', '/groups/d', '/groups/e']);
    await user.click(button('Owed to you'));
    expect(names()).toEqual(['/groups/b']);
    await user.click(button('You owe'));
    expect(names()).toEqual(['/groups/e']);
    expect(overall).toHaveTextContent('You’re owed overall$20.00');
    expect(overall).toHaveTextContent('owed to you$60.00');
    expect(overall).toHaveTextContent('you owe$40.00');
    await user.type(search, 'zzz');
    expect(names()).toEqual([]);
    await user.click(button('Clear filters'));
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(button('All')).toHaveAttribute('aria-pressed', 'true');
    expect(names()).toHaveLength(5);
  });

  test('does not lose a payment made before the first expense', async () => {
    await open([group({ totalSpentCents: 0, netCents: 1500, totalUnsettledCents: 1500 })]);
    const row = screen.getByRole('link', { name: /Tahoe/ });
    expect(row).toHaveTextContent('+$15.00');
    expect(row).toHaveTextContent('updated 2d ago');
    expect(screen.queryByText(/add your first expense/i)).not.toBeInTheDocument();
  });

  test('clears hidden selections before archiving the remaining group', async () => {
    const { groupsApi } = await import('../lib/groups');
    const user = await open(sample());
    await user.click(button('Select'));
    await user.click(screen.getByRole('button', { name: /Lake trip/ }));
    await user.click(screen.getByRole('button', { name: /The apartment/ }));
    await user.click(button('You owe'));
    expect(screen.getByText('1 selected')).toBeVisible();
    await user.click(button('Archive'));
    await screen.findByRole('button', { name: 'Clear filters' });
    expect(groupsApi.setArchived).toHaveBeenCalledExactlyOnceWith('c', true, 'u1');
    await user.click(button('Clear filters'));
    expect(names()).toEqual(['/groups/b', '/groups/a', '/groups/d']);
  });

  test('an archived-only account can search without entering selection or changing totals', async () => {
    const user = await open(sample().map((g) => ({ ...g, archived: true })));
    expect(screen.queryByRole('region', { name: 'Overall balance' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'trip');
    await user.click(button('Archived (3)'));
    expect(names()).toHaveLength(3);
  });
});
