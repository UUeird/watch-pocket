import { expect, test } from '@playwright/test';

// Dial and Bracelet read plural only where there is more than one.
test.describe('Dial and Bracelet labels', () => {
  test('a reference with one dial and two bracelets says Dial and Bracelets', async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    await expect(page.getByText('Dial', { exact: true })).toBeVisible();
    await expect(page.getByText('Bracelets', { exact: true })).toBeVisible();
    await expect(page.getByText('Dials', { exact: true })).toHaveCount(0);
  });

  test('a reference with two dials says Dials', async ({ page }) => {
    await page.goto('brands/rolex/cosmograph-daytona/cosmograph-daytona/116500ln/');
    await expect(page.getByText('Dials', { exact: true })).toBeVisible();
  });

  test("a model's table is plural where any reference in it has more than one", async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/');
    const heads = page.locator('table').first().locator('th');
    await expect(heads.filter({ hasText: /^Dial$/ })).toHaveCount(1);
    await expect(heads.filter({ hasText: /^Bracelets$/ })).toHaveCount(1);
  });
});
