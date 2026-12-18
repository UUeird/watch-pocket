import { expect, test } from '@playwright/test';

test('the header shows the logo symbol beside the name, and pages link the favicon', async ({ page, request }) => {
  await page.goto('brands/botta/');
  const wordmark = page.locator('header .wordmark');
  await expect(wordmark.locator('svg.emblem')).toBeVisible();
  await expect(wordmark.locator('.name')).toHaveText('WatchPocket');

  for (const rel of ['icon', 'apple-touch-icon']) {
    const icon = await page.locator(`head link[rel="${rel}"]`).getAttribute('href');
    expect((await request.get(icon!)).status()).toBe(200);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the symbol stands alone away from the home page, and still names the site to screen readers', async ({ page }) => {
    await page.goto('brands/botta/');
    await expect(page.locator('header .wordmark svg.emblem')).toBeVisible();
    await expect(page.getByRole('link', { name: 'WatchPocket' })).toBeVisible();
  });
});
