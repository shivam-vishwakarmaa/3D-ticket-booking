import { expect, test } from '@playwright/test';
import { openArena, sitIn } from './helpers';

test('fits the screen and can hold a seat', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only for phones');
  await openArena(page, '#meridian-stadium');

  // A phone zooms out when a page is too wide, so measure against its real width.
  const screenWidth = page.viewportSize()!.width;
  const pageWidth = () => page.evaluate(() => window.innerWidth);
  expect(await pageWidth()).toBeLessThanOrEqual(screenWidth);

  await sitIn(page, '311');
  await page.getByRole('button', { name: 'Hold this seat' }).tap();
  await expect(page.getByRole('button', { name: 'Book now' })).toBeInViewport();
  expect(await pageWidth()).toBeLessThanOrEqual(screenWidth);
});
