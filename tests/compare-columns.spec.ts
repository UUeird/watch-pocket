import { expect, test, type Page } from '@playwright/test';

// A model's Compare table leaves out a column none of its references has a value for, and one they all share, which is
// said once above it. On a phone, two picked references stand side by side instead.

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

test('a fact every reference shares is said once above the table, not in a column', async ({ page }) => {
  await page.goto('brands/studio-underd0g/01series/01series-chronograph/compare/');
  await expect(page.locator('.shared')).toContainText('Same for all 4');
  await expect(page.locator('.shared')).toContainText('steel');
  const shown = await headers(page);
  expect(shown).not.toContain('Case material');
  expect(shown).toContain('Dial');
});

test.describe('Compare on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('sets two picked references side by side, listing only what differs', async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/compare/');
    await expect(page.locator('.compare table')).toBeHidden();
    const differences = page.locator('.differences');
    const fact = (name: string) => differences.locator('div').filter({ has: page.locator('dt', { hasText: name }) }).locator('dd');
    await expect(fact('On sale')).toHaveText(['1989–2007', '2007–2019']);
    await expect(differences).not.toContainText('Case material');

    // Another pick changes the facts, the photo's link and what is the same.
    await page.getByLabel('First reference').selectOption({ label: await page.locator('option', { hasText: '116710BLNR' }).first().innerText() });
    await expect(fact('On sale')).toHaveText(['2013–2019', '2007–2019']);
    await expect(fact('Movement')).toHaveCount(0);
    await expect(page.locator('.pick').first().getByRole('link')).toHaveAttribute('href', /116710blnr\/$/);
    await page.getByText(/^Same on both/).click();
    await expect(page.locator('.same dl')).toContainText('Automatic · 3186');
    await expect(page.locator('.same dl')).toContainText('steel');

    const box = page.locator('.compare [data-scroller]');
    expect(await box.evaluate((each) => each.scrollWidth - each.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("can't set a reference beside itself", async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/compare/');
    await expect(page.getByLabel('Second reference').locator('option[value="0"]')).toBeDisabled();
    await expect(page.getByLabel('First reference').locator('option[value="1"]')).toBeDisabled();
  });
});
