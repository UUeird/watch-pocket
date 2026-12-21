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
    await expect(page.locator('.facts .website-badge')).toHaveText(/tourbywatches\.com/);
  });

  test('lists what it makes as badges, lined up with its other facts', async ({ page }) => {
    await page.goto('brands/rolex/');
    await expect(page.locator('.facts .website-badge')).toHaveText(/rolex\.com/);
    await expect(page.locator('.facts .makes-badge')).toHaveText(['Mechanical watches', 'Quartz watches', 'Movements']);
    const lefts = await page.locator('.facts > dd').evaluateAll((values) => values.map((value) => Math.round(value.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBe(1);
  });

  test('shows its segment as a badge and its status beside its name', async ({ page }) => {
    await page.goto('brands/rolex/');
    await expect(page.locator('.facts .segment')).toHaveText(/💎\s*luxury/i);
    await expect(page.locator('.title-row .status')).toHaveText('Active since 1905');
  });

  test('has no Ownership section without an owner on record', async ({ page }) => {
    await page.goto('brands/47zero/');
    await expect(page.getByRole('heading', { name: 'Ownership' })).toHaveCount(0);
    await expect(page.locator('dl.facts')).toContainText('Independent (47zero.com, 47zero.com (2))');
  });

  test('gives stakes in a table that fits a phone, the country as a flag and the source as an icon', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('brands/hamilton/');
    await page.getByRole('button', { name: 'About Hamilton' }).click();
    const table = page.locator('.table-wrap', { has: page.getByRole('link', { name: 'Illinois Watch Co.' }) });
    await expect(table.getByRole('columnheader')).toHaveText(['Brand', 'Nation of origin', 'Held', 'Source']);
    await expect(table.getByRole('link', { name: 'United States' })).toHaveAttribute('href', /\/countries\/united-states\/$/);
    await expect(table).toContainText('1927–present');
    await expect(table.getByRole('link', { name: /^Source: en\.wikipedia\.org/ })).toBeVisible();
    expect(await table.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  });
});
