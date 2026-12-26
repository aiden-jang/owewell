import { openBalances } from './ledger-fixtures';
import { mkdir } from 'node:fs/promises';
import { setupLedger, expectNoHorizontalOverflow, expect, signIn, test, type Page } from './fixtures';

/*
 * One person's path through owewell, in a real browser against the real Worker and a real D1.
 *
 * Everything else here tests a layer: the ledger nets to zero, a component renders, a route
 * refuses a non-member. None of it knows whether somebody can start with an empty account and end
 * up looking at a correct "owes you" figure, which is the only thing the app is for.
 */

async function newGroup(page: Page, name: string): Promise<void> {
  if (new URL(page.url()).pathname !== '/') await page.goto('/');
  await page.getByRole('button', { name: /^(New group|Create your first group)$/ }).click();
  const sheet = page.getByRole('dialog', { name: 'New group' });
  await sheet.getByRole('textbox', { name: 'Group name' }).fill(name);
  await sheet.getByRole('button', { name: 'Create group', exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

test.describe('from an empty account to a balance', () => {
  test('a group, an expense, and the recorded payment that settles it', async ({ page }) => {
    await signIn(page);
    await page.goto('/');
    await expect(page.getByText('The calm before the tab.')).toBeVisible();
    if (process.env.UI_QA_CAPTURE) {
      await page.route('**/api/groups', (route) => route.fulfill({ json: { groups: [] } }));
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Create your first group' })).toBeVisible();
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({
          path: `../../test-results/visual-review/dashboard-empty-${width}.png`,
          fullPage: true,
          animations: 'disabled',
        });
      }
      await page.unroute('**/api/groups');
    }
    const groupName = `Trip to Lisbon ${Date.now()}`;
    await newGroup(page, groupName);

    // --- a second person, or there is nothing to split ------------------------------------
    await page.getByRole('button', { name: 'Add people', exact: true }).click();
    await page.getByPlaceholder('Add someone by name').fill('Sam');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('button', { name: /Options for Sam/ })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).first().click();

    // --- an expense Robin paid for both of them -------------------------------------------
    await page.getByRole('button', { name: 'Add expense' }).first().click();
    for (const [raw, formatted] of [
      ['.50', '0.50'],
      ['12.', '12.00'],
      ['$1,200.50', '1200.50'],
    ]) {
      await page.getByLabel('Amount').fill(raw!);
      await page.getByLabel('What the expense was for').focus();
      await expect(page.getByLabel('Amount')).toHaveValue(formatted!);
    }
    await page.getByLabel('Amount').fill('40.00');
    await page.getByLabel('What the expense was for').fill('Dinner');
    // The form's submit carries the same words as the button that opened it.
    await page.locator('form').getByRole('button', { name: 'Add expense' }).click();

    // --- the split it produces ------------------------------------------------------------
    // Forty dollars, paid by Robin, split two ways: Sam owes twenty and the group says so.
    const dinner = page.getByRole('button', {
      name: 'Dinner Robin paid · Split equally $40.00 Your share $20.00 See details.',
      exact: true,
    });
    await expect(dinner).toBeVisible();
    await expect(dinner.getByText('Your share $20.00', { exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`${groupName} · owewell`);
    await page.evaluate(() => {
      window.print = () => {
        document.documentElement.dataset.printRequested = 'yes';
      };
    });
    await page.getByRole('button', { name: 'Group options', exact: true }).click();
    const downloadWait = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Export activity', exact: true }).click();
    const csv = await downloadWait;
    const exportDay = await page.evaluate(() => {
      const now = new Date();
      return [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-');
    });
    const slug = groupName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    expect(csv.suggestedFilename()).toBe(`${slug}-activity-${exportDay}.csv`);
    await page.getByRole('button', { name: 'Group options', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Print recap / Save PDF' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-print-requested', 'yes');
    await page.emulateMedia({ media: 'print' });
    const print = page.getByRole('article', { name: 'Printable group recap' });
    await expect(print).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Log out', exact: true, includeHidden: true }),
    ).toBeHidden();
    await expect(print.getByRole('heading', { name: groupName })).toBeVisible();
    await expect(print.getByRole('row', { name: 'Sam Owes $20.00' })).toBeVisible();
    await expect(print.getByText('Dinner', { exact: false })).toBeVisible();
    await expect(print.getByText('No payments recorded.')).toBeVisible();
    if (process.env.UI_QA_CAPTURE) {
      await page.screenshot({
        path: '../../test-results/visual-review/print-recap.png',
        fullPage: true,
        animations: 'disabled',
      });
      if (test.info().project.name === 'chromium')
        await page.pdf({ path: '../../test-results/visual-review/print-recap.pdf', format: 'A4' });
    }
    await page.emulateMedia({ media: 'screen' });
    const balance = page.locator('.balance-hero');
    await expect(balance.getByText("You're owed", { exact: true })).toBeVisible();
    await expect(balance.locator('.group-amount')).toHaveText('$20.00');
    await page.getByRole('link', { name: 'Spending', exact: true }).click();
    await expect(page.getByText('Daily spending')).toBeVisible();
    await page.getByRole('link', { name: 'My activity' }).click();
    await expect(page.locator('.mineTotal .amount .sr-only')).toHaveText('$40.00');
    await page.getByRole('button', { name: 'My share', exact: true }).click();
    await expect(page.locator('.mineTotal .amount .sr-only')).toHaveText('$20.00');
    await expectNoHorizontalOverflow(page);
    await page.getByRole('link', { name: `Back to ${groupName}` }).click();
    await expect(dinner).toBeVisible();
    await openBalances(page);
    const plan = page.locator('.settlement-plan');
    await expect(plan.getByRole('heading', { name: 'Suggested payments', exact: true })).toBeVisible();
    await expect(plan.getByText('1 transfer left', { exact: true })).toBeVisible();
    await expect(plan.locator('.transfer-amount')).toHaveText('$20.00 remaining');
    await page.goto('/');
    await expect(page.getByText('Owed to you', { exact: true }).first()).toBeVisible();
    if (process.env.UI_QA_CAPTURE) {
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({
          path: `../../test-results/visual-review/dashboard-balance-${width}.png`,
          fullPage: true,
          animations: 'disabled',
        });
      }
    }
    await page.getByRole('link').filter({ hasText: groupName }).click();
    await openBalances(page);
    await expect(page.getByText('1 transfer left')).toBeVisible();

    // Recording is a separate step from paying, with the exact record reviewed first.
    await page.getByRole('button', { name: 'Record payment', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Record this payment?' });
    await expect(confirmation).toContainText('Sam paid Robin $20.00 via Cash.');
    await confirmation.getByRole('button', { name: 'Record payment', exact: true }).click();
    const receipt = page.getByRole('region', { name: 'Payment recorded' });
    await expect(receipt).toContainText('$20.00');
    await expect(receipt).toContainText('Sam paid Robin via Cash');
    await expect(receipt).toContainText('Everyone is settled');
    await expect(balance.getByText('All settled', { exact: true })).toBeVisible();
    const recap = page.locator('.settled-recap');
    await expect(recap.getByRole('heading', { name: 'All settled.', exact: true })).toBeVisible();
    const largest = recap.getByRole('listitem').filter({ hasText: 'Biggest expense' });
    await expect(largest.getByText('Dinner', { exact: true })).toBeVisible();
    await expect(largest.getByText('$40.00', { exact: true })).toBeVisible();
    await recap.getByRole('button', { name: 'Preview shared recap' }).click();
    const preview = recap.getByRole('region', { name: 'Recap preview' });
    await expect(preview).toContainText('$40.00 split across 2 people');
    await expect(preview).not.toContainText('Your share');
    await recap.getByRole('button', { name: 'Close preview' }).click();
    await expect(preview).toBeHidden();
    if (process.env.CAPTURE_DETAILS) {
      const folder = new URL('../../../test-results/visual-review/refinements-oct15/', import.meta.url)
        .pathname;
      await mkdir(folder, { recursive: true });
      for (const [name, width, height] of [
        ['desktop', 1440, 900],
        ['mobile', 390, 844],
      ] as const) {
        await page.setViewportSize({ width, height });
        await receipt.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `${folder}receipt-${name}.png`,
          fullPage: false,
          animations: 'disabled',
        });
      }
    }
    await receipt.getByRole('button', { name: 'Undo this payment', exact: true }).click();
    const undo = page.getByRole('dialog', { name: 'Undo this payment?' });
    await undo.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(receipt).toBeHidden();
    await openBalances(page);
    await expect(page.getByText('1 transfer left')).toBeVisible();
  });
});

test('group settings remain usable with long names and dark mode', async ({ page }) => {
  await signIn(page);
  const earlierGroup = await setupLedger(page).post('/api/groups', {
    data: { name: `Earlier settings group ${Date.now()}` },
  });
  expect(earlierGroup.ok()).toBe(true);
  const name = `A long weekend with friends, dinners and questionable plans ${Date.now()}`;
  await newGroup(page, name);
  await expect(page.getByRole('combobox', { name: 'Switch group', exact: true })).toBeVisible();
  if (process.env.UI_CONSISTENCY_CAPTURE) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({
        path: `../../test-results/visual-review/group-title-light-${width}.png`,
        fullPage: false,
        animations: 'disabled',
      });
    }
  }
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('button', { name: 'Group options', exact: true }).click();
    await expect(page.getByRole('menuitem', { name: 'Members', exact: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Export activity' })).toBeFocused();
    if (process.env.UI_CONSISTENCY_CAPTURE) {
      await page.screenshot({
        path: `../../test-results/visual-review/group-options-dark-${width}.png`,
        fullPage: false,
        animations: 'disabled',
      });
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Group options', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Group options', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Rename', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Group name', exact: true })).toHaveValue(name);
    if (process.env.UI_CONSISTENCY_CAPTURE) {
      await page.screenshot({
        path: `../../test-results/visual-review/group-rename-dark-${width}.png`,
        fullPage: false,
        animations: 'disabled',
      });
    }
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Group options', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Members', exact: true }).click();
    if (width === 1280) {
      await page
        .getByRole('textbox', { name: 'Member name to add' })
        .fill('Alexandria With A Rather Long Name');
      await page.getByRole('button', { name: 'Add', exact: true }).click();
    }
    await expect(
      page.getByRole('button', { name: 'Options for Alexandria With A Rather Long Name' }),
    ).toBeVisible();
    if (process.env.UI_CONSISTENCY_CAPTURE) {
      await expect(page.getByRole('textbox', { name: 'Member name to add' })).toHaveValue('');
      await expect(page.locator('.toast')).toHaveCount(0);
      await page.screenshot({
        path: `../../test-results/visual-review/group-members-dark-${width}.png`,
        fullPage: false,
        animations: 'disabled',
      });
    }
    await expectNoHorizontalOverflow(page);
    await page.getByRole('button', { name: 'Close', exact: true }).first().click();
  }
  await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
  await page.getByLabel('Amount', { exact: true }).fill('123456.78');
  const description = 'A rather large shared booking with a long description';
  const note = 'ReceiptReference' + 'x'.repeat(180);
  await page.getByLabel('What the expense was for').fill(description);
  await page.getByText('Category, date & note', { exact: true }).click();
  await page.getByLabel('Note', { exact: true }).fill(note);
  await page.locator('form').getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Activity', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  await page
    .getByRole('button', {
      name: `${description} Robin paid · Split equally $123,456.78 Your share $61,728.39 See details.`,
      exact: true,
    })
    .click();
  await expect(page.getByRole('dialog')).toContainText(note);
  await expect(page.locator('.toast')).toHaveCount(0);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page);
    if (process.env.UI_CONSISTENCY_CAPTURE) {
      await page.screenshot({
        path: `../../test-results/visual-review/expense-long-dark-${width}.png`,
        fullPage: false,
        animations: 'disabled',
      });
    }
  }
});

test('the signed-out calculator keeps both palettes usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (value: string) => sessionStorage.setItem('copied-summary', value) },
    });
  });
  await page.goto('/split');
  await expect(page.getByRole('heading', { name: 'Split the bill. Keep the peace.' })).toBeVisible();
  const reassurance = page.getByText('No account needed to split a bill.', { exact: true });
  const amount = page.getByLabel('Bill amount');
  const person = page.getByLabel('Person 2 name');
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: theme, exact: true }).click();
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 780 : 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await expectNoHorizontalOverflow(page);
      await expect(reassurance).toBeInViewport({ ratio: 1 });
      const amountHeight = await amount.evaluate(
        (field) => field.closest('label')?.getBoundingClientRect().height,
      );
      expect(amountHeight).toBeGreaterThanOrEqual(44);
      expect((await person.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      if (process.env.UI_PALETTE_CAPTURE) {
        await page.screenshot({
          path: `../../test-results/visual-review/landing-teal-${theme.toLowerCase()}-${width}.png`,
          fullPage: true,
          animations: 'disabled',
        });
      }
    }
  }
  await page.getByRole('button', { name: /Try a \$48 example/ }).click();
  await expect(page.locator('.split-balance')).toContainText(/You’re owed\s*\$32\.00/);
  await expect(page.getByRole('complementary', { name: 'Your split' })).toBeFocused();
  await page.keyboard.press('Tab');
  const copy = page.getByRole('button', { name: 'Copy summary', exact: true });
  await expect(copy).toBeFocused();
  await expect(copy).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(amount).toBeVisible();
  await expect(amount).toHaveValue('48');
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(amount).toBeVisible();
  await copy.click();
  await expect(page.getByRole('button', { name: 'Split copied' })).toBeVisible();
  const copied = await page.evaluate(() => sessionStorage.getItem('copied-summary'));
  expect(copied).toContain('Sam owes me $16.00');
  expect(copied).toContain('Jo owes me $16.00');
  await expect(page.getByRole('button', { name: 'Sign in to save split' })).toBeEnabled();
  await expect(page.getByText(/Sign in or create an account to keep this split/)).toBeVisible();
  if (process.env.UI_PALETTE_CAPTURE) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: `../../test-results/visual-review/guest-save-dark-${width}.png`,
        fullPage: true,
        animations: 'disabled',
      });
    }
  }
});

test('unfinished work survives sign-in failures and offline payments', async ({ page }) => {
  await signIn(page);
  await newGroup(page, `Recovery check ${Date.now()}`);
  await page.getByRole('button', { name: 'Group options', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Members', exact: true }).click();
  await page.getByRole('textbox', { name: 'Member name to add' }).fill('Sam');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Member name to add' })).toHaveValue('');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('.toast')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
  await page.getByLabel('Amount', { exact: true }).fill('40');
  await page.getByLabel('Amount', { exact: true }).press('Enter');
  await expect(page.getByLabel('What the expense was for')).toBeFocused();
  await page.getByLabel('What the expense was for').fill('Recovery dinner');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 520 });
    await page.getByLabel('Amount', { exact: true }).fill('123456.78');
    await page.getByLabel('Amount', { exact: true }).press('Enter');
    await expect(page.getByLabel('What the expense was for')).toBeFocused();
    expect(
      await page.locator('.sheet-content').evaluate((sheet) => sheet.scrollWidth <= sheet.clientWidth),
    ).toBe(true);
    const memberChoices = page
      .getByRole('dialog')
      .locator('label')
      .filter({ has: page.locator('input[type=checkbox]') });
    for (const choice of await memberChoices.all()) {
      expect((await choice.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    if (process.env.UI_MOBILE_CAPTURE)
      await page.screenshot({
        path: `../../test-results/visual-review/mobile-input-${width}.png`,
        animations: 'disabled',
      });
  }
  await page.getByLabel('Amount', { exact: true }).fill('40');
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.route('**/api/groups/*/expenses', (route) => {
    if (route.request().method() === 'POST')
      return route.fulfill({ status: 401, json: { message: 'Unauthorized' } });
    return route.continue();
  });
  await page.locator('form').getByRole('button', { name: 'Add expense', exact: true }).click();
  const recovery = page.getByRole('link', { name: 'Sign in again (opens a new tab)' });
  await expect(recovery).toBeVisible();
  await expect(recovery).toHaveAttribute('target', '_blank');
  await expect(recovery).toHaveAttribute('href', /^\/sign-in#return_to=.*groups/);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await recovery.evaluate((link) => link.scrollIntoView({ block: 'center' }));
    expect(
      await recovery.evaluate((link) => {
        const rect = link.getBoundingClientRect();
        return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === link;
      }),
    ).toBe(true);
    if (process.env.UI_RECOVERY_CAPTURE)
      await page.screenshot({
        path: `../../test-results/visual-review/session-recovery-${width}.png`,
        animations: 'disabled',
      });
  }
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    if (process.env.UI_RECOVERY_CAPTURE)
      await page.screenshot({
        path: `../../test-results/visual-review/discard-recovery-${width}.png`,
        animations: 'disabled',
      });
  }
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('40.00');
  await expect(page.getByLabel('What the expense was for')).toHaveValue('Recovery dinner');
  await page.unroute('**/api/groups/*/expenses');
  await page.locator('form').getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByLabel('Amount', { exact: true })).toBeHidden();
  await openBalances(page);
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Record this payment?' })
    .getByRole('button', { name: 'Record a different amount', exact: true })
    .click();
  await expect(page.getByLabel('Who paid', { exact: true }).locator('option:checked')).toHaveText('Sam');
  await expect(page.getByLabel('Paid to', { exact: true }).locator('option:checked')).toHaveText('Robin');
  await page.getByLabel('Amount', { exact: true }).fill('5');
  await page.context().setOffline(true);
  await page
    .getByRole('dialog', { name: 'Record payment' })
    .getByRole('button', { name: 'Record payment', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  await expect(page.getByText('Waiting for signal · not counted yet')).toBeVisible();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('owewell:outbox') ?? '[]'));
  expect(before).toHaveLength(1);
  expect(before[0]).toMatchObject({ kind: 'settlement', amountCents: 500 });
  await page.context().setOffline(false);
  await expect(page.getByText('Waiting for signal · not counted yet')).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('owewell:outbox') ?? '[]').length))
    .toBe(0);
  await openBalances(page);
  const remaining = page.locator('.settlement-plan .transfer-amount');
  await expect(remaining).toBeVisible();
  await expect(remaining).toHaveText('$15.00 remaining');
});

test('an uneven equal split explains the preview and names its saved rounding share', async ({ page }) => {
  await signIn(page);
  await newGroup(page, `Rounding review ${Date.now()}`);
  await page.getByRole('button', { name: /member. Open the member list/ }).click();
  for (const name of ['Sam', 'Alex']) {
    await page.getByPlaceholder('Add someone by name').fill(name);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('button', { name: `Options for ${name}`, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Close', exact: true }).first().click();
  await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
  const extras = page.getByText('Category, date & note', { exact: true });
  await extras.click();
  const categories = page.getByRole('group', { name: 'Category', exact: true });
  await expect(categories).toBeVisible();
  const food = categories.getByRole('button', { name: 'Food & Drink', exact: true });
  await food.click();
  await expect(food).toHaveAttribute('aria-pressed', 'true');
  await extras.click();
  await expect(categories).toBeHidden();
  const amount = page.getByLabel('Amount', { exact: true });
  await amount.pressSequentially('abc');
  await expect(amount).toHaveValue('');
  await amount.fill('1.00');
  await expect(page.getByText(/Your share \$0\.33–\$0\.34/)).toBeVisible();
  await page.getByLabel('What the expense was for').fill('One dollar, three people');
  await expect(page.getByText(/The total needs a rounding cent/)).toBeVisible();
  await page.locator('form').getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add expense', exact: true })).toBeHidden();
  await page
    .getByRole('button', {
      name: /^One dollar, three people Robin paid · Split equally \$1\.00 Your share \$0\.3[34] See details\.$/,
    })
    .click();
  const rounding = page.getByText(/The total doesn’t divide evenly/);
  await expect(rounding).toBeVisible();
  await expect(rounding).toContainText('one extra cent');
  await expect(page.locator('.toast')).toHaveCount(0);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await rounding.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: test.info().outputPath(`refinement-rounding-${width}.png`),
      animations: 'disabled',
    });
    await expectNoHorizontalOverflow(page);
  }
});
