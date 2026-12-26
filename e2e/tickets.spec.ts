import { expect, test } from '@playwright/test';
import { browseSection, expectAllConfirmed, heldSeats, openArena, sitIn } from './helpers';

test('shows a ticket from any concert, and gives its seat back when cancelled', async ({
  page,
}) => {
  await page.goto('/#/tickets');
  await expect(page.getByText('You have no tickets yet')).toBeVisible();

  await openArena(page, 'paper-monsoon');
  const seat = (await sitIn(page, '103')).replace('Section ', '');
  await page.getByRole('button', { name: 'Hold this seat' }).click();
  await page.getByRole('button', { name: 'Book now' }).click();
  await page.getByLabel('Name on the ticket').fill('Asha Rao');
  await page.keyboard.press('Enter');
  await expect(page.getByText('You are going to see Paper Monsoon')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'My tickets (1)' }).click();
  await page.reload();
  const ticket = page.getByRole('main').getByRole('listitem');
  await expect(ticket).toContainText('Asha Rao');
  await expect(ticket).toContainText(seat);

  // From the ticket straight into its seat.
  await ticket.getByRole('link', { name: 'See your view' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Section ${seat}`);
  await expect(page.getByText('You have a ticket for this seat.')).toBeVisible();
  await page.goBack();

  await ticket.getByRole('button', { name: /^Cancel ticket/ }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(ticket).toHaveCount(1);
  await ticket.getByRole('button', { name: /^Cancel ticket/ }).click();
  await page.getByRole('button', { name: 'Cancel ticket', exact: true }).click();
  await expect(page.getByText(/is cancelled, and its seats are free again/)).toBeVisible();
  await expect(page.getByText('You have no tickets yet')).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();

  await openArena(page, 'paper-monsoon');
  await browseSection(page, '103');
  const [, name] = seat.split(/, (.*)/);
  await expect(page.getByRole('gridcell', { name: `${name}, free` })).toBeVisible();
});

test('keeps held seats after a refresh on another page', async ({ page }) => {
  await openArena(page);
  await sitIn(page, '210');
  await page.getByRole('button', { name: 'Hold this seat' }).click();
  await expectAllConfirmed(page);

  await page.getByRole('link', { name: 'SeatStorm' }).click();
  await page.reload();
  // Longer than the server waits for someone who has left.
  await page.waitForTimeout(11_000);
  await page.getByRole('link', { name: 'The Glasshouse Tigers' }).click();
  await expect(heldSeats(page)).toHaveCount(1);
});
