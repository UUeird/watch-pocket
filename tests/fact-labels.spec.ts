import { expect, test } from '@playwright/test';

// Case material, Complication, Dial and Bracelet read plural only where there is more than one.
test.describe('Dial and Bracelet labels', () => {
  test('a reference with one dial and two bracelets says Dial and Bracelets', async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    await expect(page.getByText('Dial', { exact: true })).toBeVisible();
    await expect(page.getByText('Bracelets', { exact: true })).toBeVisible();
    await expect(page.getByText('Dials', { exact: true })).toHaveCount(0);
  });

  test('a reference with one case material and two complications says Case material and Complications', async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    await expect(page.getByText('Case material', { exact: true })).toBeVisible();
    await expect(page.getByText('Complications', { exact: true })).toBeVisible();
  });

  test('a reference with two dials says Dials', async ({ page }) => {
    await page.goto('brands/rolex/cosmograph-daytona/cosmograph-daytona/116500ln/');
    await expect(page.getByText('Dials', { exact: true })).toBeVisible();
  });

  test("a model's table is plural where any reference in it has more than one", async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/compare/');
    const heads = page.locator('table').first().locator('th');
    // Every reference here has the same dial, so it is said once above the table.
    await expect(page.locator('.shared dt').filter({ hasText: /^Dial$/ })).toHaveCount(1);
    await expect(heads.filter({ hasText: /^Bracelets$/ })).toHaveCount(1);
  });

  test('a watch with no complications has no Complications line', async ({ page }) => {
    await page.goto('brands/rolex/air-king/air-king/126900/');
    await expect(page.getByText('Movement', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Complications?$/)).toHaveCount(0);
    await expect(page.getByText('Time only')).toHaveCount(0);
  });

  test('a movement with no complications has no Complications line', async ({ page }) => {
    await page.goto('movements/blancpain/1153/');
    await expect(page.getByText('Kind', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Complications?$/)).toHaveCount(0);
    await expect(page.getByText('Time only')).toHaveCount(0);
  });
});
