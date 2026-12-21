import { expect, test, type Page } from '@playwright/test';

// A model's Compare table leaves out a column none of its references has a value for.

const headers = async (page: Page) =>
  (await page.locator('.compare thead th').allTextContents()).map((text) => text.trim()).filter(Boolean);

test('a column no reference has a value for is left out', async ({ page }) => {
  // Apple Watch Ultra records case colors but no movement or complications.
  await page.goto('brands/apple/apple-watch/apple-watch-ultra/compare/');
  const shown = await headers(page);
  expect(shown).toContain('Case colors');
  expect(shown).not.toContain('Movement');
  expect(shown).not.toContain('Complications');
});

test('a column some reference has a value for is kept, with a cell in every row', async ({ page }) => {
  // The Submariner (no date) records a movement but no case colors, and has no complications, which leaves no column for them.
  await page.goto('brands/rolex/submariner/submariner/compare/');
  const shown = await headers(page);
  expect(shown).toEqual(expect.arrayContaining(['Reference', 'Movement']));
  expect(shown).not.toContain('Case colors');
  expect(shown).not.toContain('Complications');
  const columns = await page.locator('.compare thead th').count();
  for (const row of await page.locator('.compare tbody tr').all()) await expect(row.locator('td')).toHaveCount(columns);
});
