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
