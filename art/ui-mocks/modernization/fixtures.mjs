export const now = '2026-10-10T12:00:00Z';

export const members = ['Alex', 'Sam'].map((displayName, index) => ({
  userId: `p${index}`,
  displayName,
  email: index ? null : 'preview@example.test',
  role: index ? 'MEMBER' : 'OWNER',
  joinedAt: now,
  isPlaceholder: !!index,
  venmoHandle: null,
  cashappCashtag: null,
  paypalHandle: null,
}));

export const groups = ['Weekend away', 'The apartment', 'Dinner club', 'Coffee, apparently'].map(
  (name, index) => ({
    id: `g${index}`,
    name,
    createdAt: now,
    archived: false,
    memberCount: 2,
    netCents: index ? -1200 : 6000,
    totalUnsettledCents: index ? 1200 : 6000,
    totalSpentCents: index ? 2400 : 12000,
    lastActivityAt: now,
    isOwner: true,
  }),
);

export const expenses = [
  {
    id: 'e1',
    description: 'Dinner',
    amountCents: 12000,
    payerId: 'p0',
    splitMethod: 'EQUAL',
    category: 'food',
    createdAt: now,
    date: now,
    note: null,
    version: 1,
    splits: members.map((member) => ({ userId: member.userId, owedCents: 6000 })),
  },
];

export const payments = [
  {
    fromUserId: 'p1',
    fromName: 'Sam',
    toUserId: 'p0',
    toName: 'Alex',
    amountCents: 6000,
  },
];

export const screens = [
  {
    id: 'split',
    title: 'Split a bill',
    note: 'Bring the amount and people into the first screen.',
    route: '/split',
  },
  {
    id: 'result',
    title: 'Split result',
    note: 'Give the answer a distinct receipt and keep copying primary.',
    route: '/split',
  },
  {
    id: 'dashboard',
    title: 'Your tabs',
    note: 'Show how the net balance breaks down and give each group a full row.',
    route: '/',
  },
  {
    id: 'group',
    title: 'Group activity',
    note: 'Keep the balance, people and next action together.',
    route: '/groups/g0',
  },
  {
    id: 'balances',
    title: 'Suggested payments',
    note: 'Make the sender, recipient and recording action easy to scan.',
    route: '/groups/g0?view=balances',
  },
  {
    id: 'expense',
    title: 'Add expense',
    note: 'Use one clear amount area and a steady action footer.',
    route: '/groups/g0',
  },
  {
    id: 'payment',
    title: 'Record payment',
    note: 'Keep the parties visible and distinguish a record from sending money.',
    route: '/groups/g0?view=balances',
  },
  {
    id: 'shared',
    title: 'Shared tab',
    note: 'Explain view-only access and put joining beside the correct name.',
    route: '/s/preview',
  },
  { id: 'empty', title: 'First group', note: 'Give a new account one clear next step.', route: '/' },
  {
    id: 'settled',
    title: 'All settled',
    note: 'Keep the completion moment warm and the recorded totals legible.',
    route: '/groups/g0?view=balances',
  },
];

export function fixture(path, screen) {
  const settled = screen === 'settled';
  const guest = ['split', 'result', 'shared'].includes(screen);
  if (path === '/api/me')
    return {
      user: guest ? null : { id: 'p0', displayName: 'Alex', email: 'preview@example.test' },
      personId: 'p0',
    };
  const active = settled ? { ...groups[0], netCents: 0, totalUnsettledCents: 0 } : groups[0];
  if (path === '/api/groups') return { groups: screen === 'empty' ? [] : [active, ...groups.slice(1)] };
  if (path === '/api/groups/g0') return { group: { ...active, createdById: 'p0', members } };
  if (path.endsWith('/expenses')) return { expenses };
  if (path.endsWith('/balances'))
    return {
      balances: members.map((member, index) => ({
        userId: member.userId,
        displayName: member.displayName,
        netCents: settled ? 0 : index ? -6000 : 6000,
        paidCents: index ? 0 : 12000,
        owedCents: 6000,
      })),
    };
  if (path.endsWith('/settlements/suggested')) return { suggested: settled ? [] : payments };
  if (path.endsWith('/settlements'))
    return {
      settlements: settled
        ? [
            {
              id: 's1',
              fromUserId: 'p1',
              toUserId: 'p0',
              amountCents: 6000,
              method: 'cash',
              createdAt: now,
            },
          ]
        : [],
    };
  if (path === '/api/shared/preview')
    return {
      summary: {
        groupId: 'g0',
        groupName: groups[0].name,
        memberCount: 2,
        totalSpentCents: 12000,
        perPersonCents: 6000,
        totalSettledCents: 0,
        members: members.map((member, index) => ({ ...member, netCents: index ? -6000 : 6000 })),
        suggested: payments,
        breakdown: [{ category: 'food', cents: 12000 }],
      },
    };
  return null;
}
