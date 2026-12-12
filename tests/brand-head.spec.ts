import { expect, test } from '@playwright/test';

test.describe("A brand page's head", () => {
  test('puts its country on the logo when it has one', async ({ page }) => {
    await page.goto('brands/adidas/');
    const country = page.locator('.logo-head .country-badge');
    await expect(country).toHaveText(/Germany$/);
  });

  test('puts its country beside its name when it has no logo', async ({ page }) => {
    await page.goto('brands/47zero/');
    await expect(page.locator('.title-row .country-badge')).toHaveText(/France$/);
    await expect(page.locator('.lede .website-badge')).toHaveText(/47zero\.com/);
  });

  test('has no Ownership section without an owner on record', async ({ page }) => {
    await page.goto('brands/47zero/');
    await expect(page.getByRole('heading', { name: 'Ownership' })).toHaveCount(0);
    await expect(page.locator('dl.facts')).toContainText('Independent (47zero.com, 47zero.com (2))');
  });
});
