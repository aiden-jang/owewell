import { expect, expectNoHorizontalOverflow, signIn, test } from './fixtures';
import { read } from './ledger-fixtures';

test('a phone search or balance filter cannot leave a hidden group selected', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 780 });
  await signIn(page);
  const { personId } = await read(page, '/api/me');
  const split = async (description: string, paidByMe: boolean) => {
    const response = await page.request.post('/api/quick-splits', {
      headers: { 'X-Owewell-Actor': personId },
      data: {
        people: [
          { name: 'Robin', isYou: true, isPayer: paidByMe },
          { name: 'Sam', isPayer: !paidByMe },
        ],
        items: [{ description, amountCents: 4000, splitMethod: 'EQUAL' }],
      },
    });
    expect(response.ok()).toBe(true);
    return (await response.json()).groupId as string;
  };
  await split('Apartment', true);
  const tripId = await split('Cabin trip', false);
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Search groups' });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const apartment = page.getByRole('button', { name: /Apartment/ });
  const trip = page.getByRole('button', { name: /Cabin trip/ });

  await button('Select').click();
  await apartment.click();
  await expect(button('Archive')).toBeVisible();
  await search.fill('TRIP');
  await expect(trip).toBeVisible();
  await expect(apartment).toHaveCount(0);
  await expect(button('Archive')).toHaveCount(0);
  await search.clear();
  await expect(apartment).toHaveAttribute('aria-pressed', 'false');

  await trip.click();
  await expect(button('Archive')).toBeVisible();
  await button('Owed to you').click();
  await expect(button('Owed to you')).toHaveAttribute('aria-pressed', 'true');
  await expect(apartment).toBeVisible();
  await expect(trip).toHaveCount(0);
  await expect(button('Archive')).toHaveCount(0);
  await button('All').click();
  await expect(trip).toHaveAttribute('aria-pressed', 'false');

  await button('Cancel').click();
  await button('You owe').click();
  await expect(button('You owe')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: /Apartment/ })).toHaveCount(0);
  const link = page.getByRole('link', { name: /Cabin trip/ });
  await expect(link).toContainText('$20.00');
  await expectNoHorizontalOverflow(page);
  await link.click();
  await expect(page).toHaveURL('/groups/' + tripId);
  await expect(page.getByRole('heading', { name: 'Cabin trip', exact: true })).toBeVisible();
});
