import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// The Docs pages and the captures they show. A missing file is caught by `npm run test:links`; this checks each one
// actually decodes, and that each recording can be played and scrubbed.
const pages = ['docs/', 'docs/logos/'];

// The Docs are left out of an ordinary build (see astro.config.mjs), so these run after `npm run test:docs`, which builds them.
test.skip(!existsSync('dist/docs'), 'The Docs are only built with DOCS=1; run `npm run test:docs`.');

test('the site nav links to the Docs', async ({ page }) => {
  await page.goto('brands/');
  await page.getByRole('navigation').first().getByRole('link', { name: 'Docs' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
});

for (const path of pages) {
  test(`${path} shows every image and recording`, async ({ page }) => {
    await page.goto(path);
    for (const image of await page.locator('article img').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    }
    for (const video of await page.locator('article video').all()) {
      await video.scrollIntoViewIfNeeded();
      await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState >= 1 && element.duration > 1)).toBe(true);
      // Scrubbing needs an index to seek by; without one the browser can't jump into the middle.
      const seekable = await video.evaluate((element: HTMLVideoElement) => element.seekable.length > 0 && element.seekable.end(0) > 1);
      expect(seekable).toBe(true);
    }
  });
}

// The site menu's rules are its own: the Docs list beside a page once took them, and fell in after the page's text.
test.describe('Docs on a desktop', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('lists the pages in a column on the left, with the text beside it', async ({ page }) => {
    await page.goto('docs/');
    const list = page.getByRole('navigation', { name: 'Docs' });
    const links = list.getByRole('link');
    const text = await page.getByRole('article').boundingBox();
    expect((await list.boundingBox())!.x).toBeLessThan(text!.x);
    expect((await links.nth(1).boundingBox())!.y).toBeGreaterThan((await links.nth(0).boundingBox())!.y);
    expect(text!.width).toBeGreaterThan(600);
  });
});
