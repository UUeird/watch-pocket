import { expect, test, type Page } from '@playwright/test';

const tag = (page: Page, property: string) => page.locator(`head meta[property="og:${property}"]`).getAttribute('content');

// What a message or post shows for a shared link.
test.describe('Link previews', () => {
  test("a reference names itself in full and shows its maker's photo", async ({ page }) => {
    await page.goto('brands/hamilton/ventura/ventura-xxl-auto/h24625330/');
    expect(await tag(page, 'title')).toBe('Hamilton Ventura XXL Auto H24625330');
    expect(await tag(page, 'image')).toContain('https://www.hamiltonwatch.com/');
    expect(await tag(page, 'url')).toContain('/brands/hamilton/ventura/ventura-xxl-auto/h24625330/');
  });

  test('our own photo goes out as a JPEG that loads', async ({ page, request }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    const image = new URL((await tag(page, 'image'))!);
    const response = await request.get(image.pathname + image.search);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('image/jpeg');
  });

  for (const path of ['', 'models/', 'ownership-groups/swatch-group/', 'countries/', '404.html']) {
    test(`a page with no photo of its own shows the site's card: /${path}`, async ({ page, request }) => {
      await page.goto(path);
      const image = new URL((await tag(page, 'image'))!);
      expect(image.pathname).toMatch(/social-card\.png$/);
      expect((await request.get(image.pathname)).status()).toBe(200);
      expect(await tag(page, 'title')).toBeTruthy();
      expect(await tag(page, 'description')).toBeTruthy();
    });
  }
});
