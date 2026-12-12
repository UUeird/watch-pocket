import { expect, test } from '@playwright/test';

// The brands list's A–Z bar is a <nav>, so the site menu's narrow-screen styles must not reach it.
test.describe('Brands A–Z bar', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('stays on one line on a phone', async ({ page }) => {
    await page.goto('brands/');
    const bar = page.getByRole('navigation', { name: 'Jump to letter' });
    const first = await bar.getByRole('link').nth(0).boundingBox();
    const second = await bar.getByRole('link').nth(1).boundingBox();
    expect(second!.y).toBe(first!.y);
    expect((await bar.boundingBox())!.height).toBeLessThan(40);
  });
});

test.describe('Filters on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('put the search box and the Filter button on one line', async ({ page }) => {
    await page.goto('brands/');
    const search = await page.getByRole('searchbox').first().boundingBox();
    const button = await page.getByRole('button', { name: 'Filter' }).boundingBox();
    expect(Math.abs(search!.y + search!.height / 2 - (button!.y + button!.height / 2))).toBeLessThan(4);
  });
});
