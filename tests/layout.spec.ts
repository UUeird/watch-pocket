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

test.describe('Search on a desktop', () => {
  test.use({ viewport: { width: 1200, height: 800 } });

  test('takes focus as the page opens, so typing searches', async ({ page }) => {
    await page.goto('brands/');
    await expect(page.getByRole('searchbox').first()).toBeFocused();
    await page.keyboard.type('rolex');
    await expect(page.getByRole('searchbox').first()).toHaveValue('rolex');
  });
});

test.describe('Search on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });

  test("doesn't take focus, which would raise the keyboard", async ({ page }) => {
    await page.goto('brands/');
    await expect(page.getByRole('searchbox').first()).not.toBeFocused();
  });
});

// A list page's "i" sits beside the wordmark, not after the nav links, where it would fall to a line of its own
// whenever they wrap. The data notice shows nowhere in the header: it is in the "i"'s note.
test.describe("A page's note on a mid-width screen", () => {
  test.use({ viewport: { width: 700, height: 800 } });

  test('stays on the line with the wordmark and carries the data notice', async ({ page }) => {
    await page.goto('brands/');
    const info = page.getByRole('button', { name: 'About this page' });
    const wordmark = await page.getByRole('link', { name: 'WatchPocket' }).boundingBox();
    const button = await info.boundingBox();
    expect(button!.y).toBeLessThan(wordmark!.y + wordmark!.height);
    expect(await page.locator('header').innerText()).not.toContain('Sample data');
    await info.click();
    await expect(page.getByRole('note')).toBeVisible();
    expect(await page.getByRole('note').innerText()).toContain('Sample data only');
  });
});

test.describe('The data notice on a wide screen', () => {
  test.use({ viewport: { width: 1400, height: 900 } });

  test("sits behind the header's \"i\" on a page without its own", async ({ page }) => {
    await page.goto('');
    expect(await page.locator('header').innerText()).not.toContain('Sample data');
    await page.getByRole('button', { name: 'About this data' }).click();
    await expect(page.getByRole('note')).toHaveText('Sample data only. Not yet verified.');
  });
});

test.describe("A page's note on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('carries the data notice', async ({ page }) => {
    await page.goto('brands/');
    await page.getByRole('button', { name: 'About this page' }).click();
    expect(await page.getByRole('note').innerText()).toContain('Sample data only');
  });
});

// Group cards pack like masonry: each sits one gap under the card above it, however tall that card's row neighbors are.
test.describe('Ownership group cards', () => {
  test.use({ viewport: { width: 1400, height: 900 } });

  test('sit one gap under the card above them, not at the end of a row', async ({ page }) => {
    await page.goto('ownership-groups/');
    const boxes = await page.locator('#group-cards > .card:visible').evaluateAll((cards) =>
      cards.slice(0, 16).map((card) => card.getBoundingClientRect().toJSON() as DOMRect),
    );
    const stacked = boxes.flatMap((box) => {
      const above = boxes.filter((other) => Math.abs(other.x - box.x) < 1 && other.bottom <= box.top).sort((a, b) => b.bottom - a.bottom)[0];
      return above ? [box.top - above.bottom] : [];
    });
    expect(stacked.length).toBeGreaterThan(4);
    for (const gap of stacked) expect(gap).toBeGreaterThanOrEqual(14), expect(gap).toBeLessThan(22);
  });
});

// A reference's facts sit beside its photo; a large photo must not take the facts' room.
test.describe('Reference page beside its photo', () => {
  test.use({ viewport: { width: 840, height: 900 } });

  test('keeps the photo in its own column', async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    await expect(page.locator('.model-photo figure img').first()).toBeVisible();
    await page.waitForLoadState('load');
    const details = (await page.locator('.details').boundingBox())!;
    const photo = (await page.locator('.model-photo').boundingBox())!;
    expect(details.width).toBeGreaterThan(300);
    expect(details.x + details.width).toBeLessThanOrEqual(photo.x);
  });
});
