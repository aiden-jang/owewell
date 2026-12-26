import { expect, expectNoHorizontalOverflow, signIn, test } from './fixtures';
import { read } from './ledger-fixtures';

test('a guest can change the payer, preview, copy and recover the bill on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => sessionStorage.setItem('copied', text) },
    });
  });
  await page.goto('/split');
  const amount = page.getByLabel('Bill amount');
  await amount.fill('35');
  await amount.press('Enter');
  const guest = page.getByLabel('Person 2 name');
  await expect(guest).toBeFocused();
  await guest.fill('Sam');
  const jump = page.getByRole('link', { name: /View split/ });
  await expect(jump).toBeInViewport({ ratio: 1 });
  await expect(jump).toContainText('You’re owed$17.50');
  await page.getByRole('button', { name: 'Set payer to Sam' }).click();
  await expect(jump).toContainText('You owe$17.50');
  await jump.click();
  const receipt = page.getByRole('complementary', { name: 'Your split' });
  await expect(receipt).toBeFocused();
  await receipt.getByRole('button', { name: 'Preview message' }).click();
  const preview = receipt.getByRole('region', { name: 'Message to copy' });
  await expect(preview).toContainText('I owe Sam $17.50');
  await receipt.getByRole('button', { name: 'Use my name' }).click();
  await expect(page.getByLabel('Person 1 name')).toBeFocused();
  await page.keyboard.type('Robin');
  await expect(preview).toContainText('Robin owes Sam $17.50');
  await receipt.getByRole('button', { name: 'Copy summary' }).click();
  await expect(page.getByRole('button', { name: 'Split copied' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(await preview.textContent());
  await receipt.getByRole('button', { name: 'Start another bill' }).click();
  await expect(amount).toBeFocused();
  await expect(amount).toHaveValue('');
  await page.reload();
  await expect(amount).toHaveValue('');
  const picker = page.getByLabel('Open another saved draft');
  await picker.selectOption({ index: 1 });
  await expect(amount).toHaveValue('35.00');
  await expect(page.getByRole('combobox', { name: 'Who paid?' }).locator('option:checked')).toHaveText('Sam');
  await expect(jump).toContainText('You owe$17.50');
  await page.setViewportSize({ width: 320, height: 650 });
  await expectNoHorizontalOverflow(page);
});

test('a restored split with two payers, tips and an odd cent agrees with the saved ledger', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/split');
  await page.getByLabel('Bill amount').fill('10.01');
  await page.getByLabel('Person 2 name').fill('Sam');
  await page.getByRole('button', { name: 'Set payer to Sam' }).click();
  await page.getByRole('button', { name: '+ Add item' }).click();
  const second = page.getByLabel('Item 2 amount');
  await expect(second).toBeFocused();
  await second.fill('4');
  await page.getByText('More options', { exact: true }).click();
  await page.getByLabel('different people paid').check();
  await page.getByLabel('Item 2 paid by').selectOption({ label: 'You' });
  await page.getByText('Add a tip', { exact: true }).click();
  await page.getByRole('button', { name: '20%', exact: true }).click();
  await expect(page.getByLabel('Item 4 amount')).toHaveValue('0.80');
  await page.reload();
  const receipt = page.getByRole('complementary', { name: 'Your split' });
  await receipt.getByRole('button', { name: 'Preview message' }).click();
  const preview = await receipt.getByRole('region', { name: 'Message to copy' }).innerText();
  expect(preview).toMatch(/^Split · \$16\.81\n2 people\n\nI owe Sam \$3\.6[01]$/);
  const debt = preview.endsWith('3.61') ? 361 : 360;
  await expect(receipt.getByText('Your share').locator('..')).toContainText(
    `$${((480 + debt) / 100).toFixed(2)}`,
  );
  await page.getByRole('button', { name: 'Save to my account' }).click();
  await expect(page).toHaveURL(/\/groups\//);
  const { balances } = await read(page, '/api' + new URL(page.url()).pathname + '/balances');
  expect(balances).toHaveLength(2);
  expect(balances).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        displayName: 'Sam',
        paidCents: 1201,
        owedCents: 1201 - debt,
        netCents: debt,
      }),
      expect.objectContaining({
        displayName: 'Robin',
        paidCents: 480,
        owedCents: 480 + debt,
        netCents: -debt,
      }),
    ]),
  );
});
