import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { browseSection, openArena, sitIn } from './helpers';

async function expectNoProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
}

test('has no detectable accessibility problems on any screen', async ({ page }) => {
  await page.goto('/');
  await expectNoProblems(page);
  await page.goto('/#/tickets');
  await expectNoProblems(page);

  await openArena(page);
  await expectNoProblems(page);

  await browseSection(page, '107');
  await expectNoProblems(page);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Find the best seats' }).click();
  await page.getByRole('button', { name: 'Search' }).click();
  await expectNoProblems(page);
  await page.keyboard.press('Escape');

  await sitIn(page, '107');
  await expectNoProblems(page);

  await page.getByRole('button', { name: 'Compare' }).click();
  await (await browseSection(page, '210')).first().click();
  await expect(page.getByText(/The stage looks/)).toBeVisible();
  await expectNoProblems(page);
});

test('still books seats when the device has no 3D', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
  await openArena(page);
  await expect(page.getByRole('alert')).toContainText('cannot run on this device');

  await sitIn(page, '107');
  await page.getByRole('button', { name: 'Hold this seat' }).click();
  await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible();
});
