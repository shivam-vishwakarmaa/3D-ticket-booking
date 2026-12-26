import { expect, test } from '@playwright/test';
import { browseSection, expectAllConfirmed, heldSeats, openArena, sitIn } from './helpers';

test('books a seat with only the keyboard, and keeps the ticket after a refresh', async ({
  page,
}) => {
  await openArena(page);
  const { keyboard } = page;

  await page.getByRole('button', { name: 'Browse by section' }).focus();
  await keyboard.press('Enter');
  // The section list has the focus first. The map is one Tab away.
  await keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveAccessibleName(/^Row A, Seat \d+/);
  await keyboard.press('ArrowDown');
  await expect(page.locator(':focus')).toHaveAccessibleName(/^Row B, Seat \d+/);
  await keyboard.press('Escape');

  await sitIn(page, '210');
  await page.getByRole('button', { name: 'Hold this seat' }).press('Enter');
  await expect(page.locator(':focus')).toHaveText('Release this seat');

  await page.getByRole('button', { name: 'Book now' }).press('Enter');
  await page.getByLabel('Name on the ticket').fill('Asha Rao');
  await keyboard.press('Enter');
  await expect(page.locator(':focus')).toContainText('You are going to see');
  await expect(page.getByRole('dialog')).toContainText('₹1,500');
  await keyboard.press('Escape');

  const ticket = page.getByRole('button', { name: /^Ticket/ });
  const name = await ticket.innerText();
  await page.reload();
  await expect(ticket).toHaveText(name);
});

test('gives a seat to only one of two people who want it', async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await openArena(first);
  await openArena(second);
  expect(await sitIn(first, '214')).toBe(await sitIn(second, '214'));

  // Both press at the same moment, before the server can answer either of them.
  const hold = { name: 'Hold this seat' };
  await Promise.all([
    first.getByRole('button', hold).click(),
    second.getByRole('button', hold).click(),
  ]);

  await expectAllConfirmed(first);
  await expectAllConfirmed(second);
  const [firstCount, secondCount] = [await heldSeats(first).count(), await heldSeats(second).count()];
  expect(firstCount + secondCount).toBe(1);

  const loser = firstCount === 0 ? first : second;
  await expect(loser.getByText(/^Someone else got .* just before you\.$/)).toBeVisible();
});
test('keeps every held seat while half of the messages are lost', async ({ page }) => {
  test.slow();
  await openArena(page);
  await page.getByRole('button', { name: 'Break the network' }).click();
  await page.getByRole('slider', { name: 'Lost messages' }).fill('50');
  await page.getByLabel('Shuffle the order').check();

  for (const section of ['205', '212']) {
    await sitIn(page, section);
    await page.getByRole('button', { name: 'Hold this seat' }).click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
  }
  // Both show at once, although nothing is confirmed yet.
  await expect(heldSeats(page)).toHaveCount(2);
  await expect(page.getByText(/^Confirmed/)).toHaveCount(2, { timeout: 60_000 });
  await expect(heldSeats(page)).toHaveCount(2);
});

test('sends a hold made while offline once the connection is back', async ({ page }) => {
  await openArena(page);
  await page.getByRole('button', { name: 'Break the network' }).click();
  await page.getByLabel('Go offline').check();
  await expect(page.getByText('You are offline')).toBeVisible();

  await sitIn(page, '208');
  await page.getByRole('button', { name: 'Hold this seat' }).click();
  await expect(page.getByText(/^Waiting/)).toBeVisible();

  await page.getByLabel('Go offline').uncheck();
  await expect(page.getByText(/^Confirmed/)).toBeVisible();
});

test('keeps seats held at one concert while looking at another', async ({ page }) => {
  await openArena(page);
  await sitIn(page, '210');
  await page.getByRole('button', { name: 'Hold this seat' }).click();
  await expectAllConfirmed(page);

  await page.getByRole('link', { name: 'SeatStorm' }).click();
  await page.getByRole('link', { name: 'Paper Monsoon' }).click();
  await expect(page).toHaveTitle(/^Paper Monsoon at Lantern Hall/);
  await expect(heldSeats(page)).toHaveCount(0);
  await browseSection(page, '204');
  await page.keyboard.press('Escape');

  await page.goBack();
  await page.goBack();
  await expect(page).toHaveTitle(/^The Glasshouse Tigers/);
  await expect(heldSeats(page)).toHaveCount(1);
});
