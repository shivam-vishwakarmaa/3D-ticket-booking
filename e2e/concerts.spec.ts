import { expect, test } from '@playwright/test';

test('keeps the search in the address, through a refresh and the Back button', async ({
  page,
}) => {
  await page.goto('/');
  const concerts = page.getByRole('main').getByRole('listitem');
  await expect(concerts).toHaveCount(12);

  await page.getByLabel('Genre').selectOption('Jazz');
  await page.getByRole('searchbox').fill('blue');
  await expect(page.getByRole('status')).toHaveText('1 concert');
  await expect(page).toHaveURL(/search=blue&genre=Jazz$/);
  await page.reload();
  await expect(concerts).toHaveCount(1);

  await page.getByRole('link', { name: 'Blue Auto Quartet' }).click();
  await expect(page).toHaveTitle(/^Blue Auto Quartet at Lantern Hall/);
  // One step back, even though the search was typed letter by letter.
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('blue');
  await expect(page.getByRole('link', { name: 'Blue Auto Quartet' })).toBeFocused();
});

test('helps when nothing matches', async ({ page }) => {
  await page.goto('/#/?search=opera&city=Pune');
  await expect(page.getByRole('status')).toHaveText('No concerts match');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('status')).toHaveText('12 concerts');
  await expect(page.getByRole('searchbox')).toBeFocused();
});

test('explains a link to a concert that does not exist', async ({ page }) => {
  await page.goto('/#/concerts/cancelled');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page does not exist');
  await page.getByRole('link', { name: 'See all upcoming concerts' }).click();
  await expect(page.getByRole('status')).toHaveText('12 concerts');
});
