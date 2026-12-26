import { expect, type Page } from '@playwright/test';

export async function openArena(page: Page, concert = 'glasshouse-tigers') {
  // The camera then jumps to a seat instead of flying, which saves time.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/#/concerts/${concert}`);
  await expect(page.getByText(/^[\d,]+ seats$/)).toBeVisible();
}

/** Opens the map of a section and returns its free seats, front row first. */
export async function browseSection(page: Page, section: string) {
  await page.getByRole('button', { name: 'Browse by section' }).click();
  await page.getByRole('dialog').getByRole('combobox').selectOption(section);
  return page.getByRole('gridcell', { name: /free$/ });
}

/** Sits in the first free seat of a section, and returns its name. */
export async function sitIn(page: Page, section: string): Promise<string> {
  const freeSeats = await browseSection(page, section);
  await freeSeats.first().click();
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toContainText(`Section ${section}`);
  return title.innerText();
}

/** The held seats, including any the server has not confirmed yet. */
export function heldSeats(page: Page) {
  return page.getByRole('button', { name: /^Remove section/ });
}

export async function expectAllConfirmed(page: Page) {
  await expect(page.getByRole('button', { name: /not confirmed yet$/ })).toHaveCount(0);
}
