import { expect, test } from '@playwright/test';

// Sources and photo credits are footnotes: folded away under one small line until clicked (see Footnote.astro).
test("a brand's sources are folded away until opened", async ({ page }) => {
  await page.goto('brands/rolex/');
  const sources = page.locator('details.sources');
  await expect(sources).not.toHaveAttribute('open');
  await expect(sources.getByRole('link').first()).toBeHidden();
  await sources.getByText(/^Sources \(\d+\)$/).click();
  await expect(sources.getByRole('link').first()).toBeVisible();
});
