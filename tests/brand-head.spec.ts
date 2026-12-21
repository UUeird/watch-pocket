import { expect, test } from '@playwright/test';

test.describe("A brand page's head", () => {
  test('gives its country of origin among its facts, not on the logo', async ({ page }) => {
    await page.goto('brands/adidas/');
    await expect(page.locator('.logo-head .country-badge')).toHaveCount(0);
    await expect(page.locator('.facts dt', { hasText: 'Origin' }).locator('+ dd')).toHaveText(/Germany/);
  });

  test('gives its country of origin among its facts when it has no logo', async ({ page }) => {
    await page.goto('brands/tourby/');
    await expect(page.locator('.facts dt', { hasText: 'Origin' }).locator('+ dd')).toHaveText(/Germany/);
    await expect(page.locator('.lede .website-badge')).toHaveText(/tourbywatches\.com/);
  });

  test('lists what it makes as badges on its segment line', async ({ page }) => {
    await page.goto('brands/rolex/');
    await expect(page.locator('.lede .website-badge')).toHaveText(/rolex\.com/);
    await expect(page.locator('.lede .makes .badge')).toHaveText(['Mechanical watches', 'Quartz watches', 'Movements']);
    await expect(page.locator('dl.facts')).not.toContainText('Makes');
  });

  test('shows its segment as a badge and its status beside its name', async ({ page }) => {
    await page.goto('brands/rolex/');
    await expect(page.locator('.lede .segment')).toHaveText(/💎\s*luxury/i);
    await expect(page.locator('.title-row .status')).toHaveText('Active since 1905');
  });

  test('has no Ownership section without an owner on record', async ({ page }) => {
    await page.goto('brands/47zero/');
    await expect(page.getByRole('heading', { name: 'Ownership' })).toHaveCount(0);
    await expect(page.locator('dl.facts')).toContainText('Independent (47zero.com, 47zero.com (2))');
  });
});
