import { expect, expectNoHorizontalOverflow, fixtureSession, signIn, test } from './fixtures';
import { dinner, queuedKinds, read, share } from './ledger-fixtures';

test('app sign-out can be retried, revokes its cookie and leaves the calculator public', async ({
  page,
  context,
}, info) => {
  await signIn(page);
  const session = await fixtureSession(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Sign out', exact: true });
  await expect(panel.getByRole('link', { name: 'Sign out of Accounts and connected apps' })).toHaveAttribute(
    'href',
    /^https:\/\/accounts\.aidenjang\.com\/logout\?return_to=/,
  );
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: info.outputPath('sign-out-' + width + '.png'), animations: 'disabled' });
  }
  const here = panel.getByRole('button', { name: 'Sign out of Owewell only' });
  await page.route(
    '**/auth/logout',
    (route) => route.fulfill({ status: 503, json: { error: 'UNAVAILABLE' } }),
    { times: 1 },
  );
  await here.click();
  await expect(panel.getByRole('alert')).toContainText('Couldn’t sign out');
  expect((await read(page, '/api/me')).personId).toBeTruthy();
  await here.click();
  await expect(page).toHaveURL(/\/split$/);
  expect((await read(page, '/api/me')).user).toBeNull();
  await context.addCookies([session]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  expect((await page.request.get('/api/groups')).status()).toBe(401);
});

test('a signed-out invitation handoff gives Accounts no invitation or claim details', async ({
  page,
  context,
}) => {
  const { path, guestIds } = await dinner(page);
  const token = await share(page, path);
  await context.clearCookies();
  await page.route('https://accounts.aidenjang.com/**', (route) => route.fulfill({ body: 'Review sign-in' }));
  await page.goto('/s/' + token);
  const starting = page.waitForRequest('**/auth/start');
  await page.getByRole('button', { name: 'This is me (Sam)' }).click();
  expect((await starting).postDataJSON()).toEqual({ returnTo: '/s/' + token + '?claim=' + guestIds[0] });
  await expect(page.getByText('Review sign-in')).toBeVisible();
  expect(page.url()).toMatch(/^https:\/\/accounts\.aidenjang\.com\/authorize\?request=[a-zA-Z\d_-]{43}$/);
});

test('a queued expense waits for its owner and replays a lost acknowledgement once', async ({
  page,
  context,
}) => {
  const { path, personId } = await dinner(page, [], 'Owner-only dinner');
  const session = await fixtureSession(context);
  await page.goto('/split');
  const clientId = crypto.randomUUID();
  const description = 'Owner-only coffee';
  const amountCents = 1120;
  const row = {
    kind: 'expense',
    ownerId: personId,
    groupId: path.split('/').at(-1),
    description,
    amountCents,
    queuedAt: 1,
    clientId,
    payload: {
      description,
      amountCents,
      payerId: personId,
      participants: [{ userId: personId }],
      splitMethod: 'EQUAL',
      clientId,
    },
  };
  await page.evaluate((row) => localStorage.setItem('owewell:outbox', JSON.stringify([row])), row);
  await signIn(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your tabs' })).toBeVisible();
  await expect(page.getByText('Owner-only dinner')).toHaveCount(0);
  expect((await page.request.get(path)).status()).toBe(404);
  expect(await queuedKinds(page)).toEqual(['expense']);
  await context.addCookies([session]);
  let attempts = 0;
  await page.route('**' + path + '/expenses', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    expect(route.request().headers()['x-owewell-actor']).toBe(personId);
    if (++attempts === 1) {
      const res = await route.fetch();
      expect(res.ok()).toBe(true);
      return route.fulfill({ status: 503, json: { error: 'UNAVAILABLE' } });
    }
    return route.continue();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Retry sync' }).click();
  await expect.poll(() => queuedKinds(page)).toEqual([]);
  expect(attempts).toBe(2);
  const ledger = await read(page, path + '/expenses');
  expect(
    ledger.expenses.filter((entry: { description: string }) => entry.description === description),
  ).toHaveLength(1);
});
