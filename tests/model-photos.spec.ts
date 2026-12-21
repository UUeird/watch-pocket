import { expect, test } from '@playwright/test';

// A 1×1 white PNG, standing in for a brand's photo so the tests don't depend on its site.
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

test.describe('Model photos', () => {
  test("shows the brand's own photo, credited, with a link to its page", async ({ page }) => {
    await page.route(/media\.richardmille\.com/, (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
    await page.goto('brands/richard-mille/rm-67/rm-67-02/');
    const figure = page.locator('[data-official-photo]');
    await expect(figure.locator('img')).toHaveAttribute('alt', 'Richard Mille RM 67-02 Automatic Winding Extra Flat');
    await expect(figure.locator('figcaption')).toContainText('Image © Richard Mille');
    await expect(page.getByRole('link', { name: /See it on richardmille\.com/ })).toHaveAttribute('href', /richardmille\.com\/collections\//);
  });

  test("drops the brand's photo when it won't load, keeping the link", async ({ page }) => {
    await page.route(/media\.richardmille\.com/, (route) => route.abort());
    await page.goto('brands/richard-mille/rm-67/rm-67-02/');
    await expect(page.locator('[data-official-photo]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /See it on richardmille\.com/ })).toBeVisible();
  });

  test("a reference's page steps through the maker's other angles after its product shot, dropping any that won't load", async ({ page }) => {
    // The route added last is tried first.
    await page.route(/(apple\.com\/newsroom|cdsassets\.apple\.com)\//, (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
    await page.route(/heart-rate-sensing/, (route) => route.abort());
    await page.goto('brands/apple/apple-watch/apple-watch-ultra/ultra-4-49-mm/');
    const shown = page.locator('.model-photo figure:visible');
    await expect(shown.locator('figcaption')).toContainText('Three quarter right');
    await expect(shown.locator('figcaption')).toContainText('Image © Apple');
    // The caseback image fails, so its thumbnail goes and three remain: the product shot, the side and the front.
    await expect(page.locator('[data-official-thumb]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Show photo 2' }).click();
    await expect(shown.locator('figcaption')).toContainText('Side');
  });

  test("a reference's page shows its own photos, the primary first, with their credits", async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    const shown = page.locator('.model-photo figure:visible');
    await expect(shown).toHaveCount(1);
    await expect(shown.locator('figcaption')).toContainText('CC BY-SA');
    await expect(page.locator('[data-official-photo]')).toHaveCount(0);
    // A thumbnail swaps in another photo, with its own credit.
    await page.getByRole('button', { name: 'Show photo 2' }).click();
    await expect(page.getByRole('button', { name: 'Show photo 2' })).toHaveAttribute('aria-pressed', 'true');
    await expect(shown.locator('figcaption')).toContainText('Peter WILSON');
  });

  test('photos say which way they show the watch, close-ups after the whole watch', async ({ page }) => {
    await page.goto('brands/omega/speedmaster/moonwatch-professional/311-30-42-30-01-005/');
    const views = await page.locator('.model-photo figure .view').allTextContents();
    expect(views.map((text) => text.replace(' · ', '').trim())).toEqual(['Front', 'Front', 'Front', 'Dial', 'Caseback', 'Dial', 'Detail']);
  });

  test("a line's tile leads with a whole watch, not the newest reference's close-up", async ({ page }) => {
    // Submariner's newest reference with a photo of our own (16613) has only a dial close-up; the model has a whole watch.
    await page.goto('brands/rolex/');
    const tile = page.locator('a[href$="/brands/rolex/submariner/"]').first();
    await expect(tile.locator('img').first()).toHaveAttribute('alt', 'Rolex Submariner Date');
  });

  test("a reference with no photo of its own doesn't borrow the model's", async ({ page }) => {
    await page.goto('brands/rolex/submariner/submariner-date/126610ln/');
    await expect(page.locator('.model-photo figure')).toHaveCount(0);
  });

  test('a model with references shows them, not a gallery, each with its photo and credit', async ({ page }) => {
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/');
    await expect(page.locator('.model-photo')).toHaveCount(0);
    await page.getByText('Photo credits').click();
    await expect(page.locator('details.credits')).toContainText('116710BLNR');
    await page.getByRole('navigation', { name: 'Catalog' }).getByRole('link', { name: 'Compare' }).click();
    await expect(page.locator('td.thumb img')).toHaveCount(2);
  });

  test('the enlarged photo grows out of the page photo and shrinks back into it, by any way of closing', async ({ page }) => {
    // Animations run ten times slower here, so a busy machine cannot finish one before the test looks for it.
    await page.addInitScript(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        const slow = typeof options === 'object' && options.duration ? { ...options, duration: Number(options.duration) * 10 } : options;
        return animate.call(this, keyframes, slow);
      };
    });
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    const lightbox = page.locator('[data-lightbox]');
    const enlarge = page.locator('.model-photo figure:visible .zoom');
    const growing = () => lightbox.evaluate((dialog) => dialog.getAnimations().length > 0);

    await enlarge.click();
    await expect(lightbox).toBeVisible();
    expect(await growing()).toBe(true);
    await page.keyboard.press('Escape');
    // Still showing while it shrinks, then gone.
    await expect(lightbox).toHaveJSProperty('open', true);
    await expect(lightbox).toHaveJSProperty('open', false);

    await expect.poll(growing).toBe(false);
    await enlarge.click();
    await expect.poll(growing).toBe(false);
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(lightbox).toHaveJSProperty('open', false);

    await enlarge.click();
    await expect.poll(growing).toBe(false);
    await page.mouse.click(5, 5);
    await expect(lightbox).toHaveJSProperty('open', false);
    // Closed for good: nothing left mid-animation, and it opens again at full size.
    await enlarge.click();
    await expect(lightbox).toBeVisible();
    await expect.poll(growing).toBe(false);
    expect((await lightbox.locator('img').boundingBox())!.width).toBeGreaterThan(400);
  });

  test('an enlarged cut-out photo floats; one with a background or a pale shadow keeps its white plate', async ({ page }) => {
    for (const [path, plate] of [
      ['brands/hamilton/ventura/ventura-xxl-auto/h24625330/', 'rgba(0, 0, 0, 0)'],
      ['brands/tissot/lovely/lovely-round/t058-009-11-031-00/', 'rgb(255, 255, 255)'],
      ['brands/rolex/gmt-master-ii/gmt-master-ii/16710/', 'rgb(255, 255, 255)'],
    ]) {
      await page.goto(path);
      const photo = page.locator('.model-photo figure:visible .zoom');
      // On the page it has the same glow behind it, or the same plate.
      await expect(photo.locator('img'), path).toHaveCSS('background-image', plate === 'rgb(255, 255, 255)' ? 'none' : /radial-gradient/);
      await photo.click();
      await expect(page.locator('[data-lightbox] img'), path).toHaveCSS('background-color', plate);
    }
  });

  test('with reduced motion the photo opens and closes at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('brands/rolex/gmt-master-ii/gmt-master-ii/16710/');
    const lightbox = page.locator('[data-lightbox]');
    await page.locator('.model-photo figure:visible .zoom').click();
    await expect(lightbox).toBeVisible();
    expect(await lightbox.evaluate((dialog) => dialog.getAnimations().length)).toBe(0);
    await page.keyboard.press('Escape');
    expect(await lightbox.evaluate((dialog: HTMLDialogElement) => dialog.open)).toBe(false);
  });
});
