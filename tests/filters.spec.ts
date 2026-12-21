import { expect, test, type Locator, type Page } from '@playwright/test';

const visibleRows = (page: Page, table: string) => page.locator(`#${table} > :is(tr, li):not([hidden])`);
const allRows = (page: Page, table: string) => page.locator(`#${table} > :is(tr, li)`);
// Picks a filter's value from the Filter menu, which drops a pill into the search box.
const filter = async (page: Page, name: string, value: string) => {
  await page.locator('.filter-button').click();
  await page.locator(`.menu .item[data-name="${name}"]`).click();
  await page.locator(`.menu .step[data-step="${name}"] .value[data-value="${value}"]`).click();
};
const pills = (page: Page) => page.locator('.search .pill');
const count = (page: Page) => page.locator('[data-count]');
const clear = (page: Page) => page.getByRole('button', { name: 'Clear filters' });

// Every visible tile's value of one of the fields the filters match.
const field = (tiles: Locator, name: string) => tiles.evaluateAll((all, key) => all.map((tile) => (tile as HTMLElement).dataset[key] ?? ''), name);
// Picks a country in the chip at the end of the tabs.
const country = async (page: Page, name: string) => {
  await page.locator('[data-country-chip] .face').click();
  await page.getByPlaceholder('Find a country').fill(name);
  await page.locator(`[data-country-chip] .option[data-country="${name}"]`).click();
};

test.describe('Brands filters', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('brands/');
  });

  test('starts unfiltered', async ({ page }) => {
    const total = await allRows(page, 'brands').count();
    expect(total).toBeGreaterThan(100);
    await expect(visibleRows(page, 'brands')).toHaveCount(total);
    await expect(count(page)).toHaveText(`${total} brands`);
    await expect(clear(page)).toBeHidden();
  });

  test('search matches a product line as well as a brand name', async ({ page }) => {
    const total = await allRows(page, 'brands').count();
    await page.getByPlaceholder('Search brands and product lines').fill('G-Shock');
    await expect(visibleRows(page, 'brands')).toHaveCount(1);
    await expect(visibleRows(page, 'brands')).toContainText('Casio');
    // Hidden means not drawn, not just marked.
    await expect(page.locator('#brands > [hidden]').first()).toBeHidden();
    await expect(count(page)).toHaveText(`1 of ${total} brands`);
    await expect(clear(page)).toBeVisible();
  });

  test('filters combine', async ({ page }) => {
    await country(page, 'Switzerland');
    await filter(page, 'segment', 'haute');
    const rows = visibleRows(page, 'brands');
    expect(await rows.count()).toBeGreaterThan(0);
    // A brand's tile is titled with its nation of origin.
    expect(new Set(await rows.evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('title'))))).toEqual(
      new Set(['Switzerland']),
    );
    expect(new Set(await rows.evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-segment'))))).toEqual(new Set(['haute']));
  });

  test('a multi-value field matches any of its values', async ({ page }) => {
    await filter(page, 'makes', 'smartwatches');
    const rows = visibleRows(page, 'brands');
    expect(await rows.count()).toBeGreaterThan(0);
    for (const makes of await rows.evaluateAll((trs) => trs.map((tr) => tr.getAttribute('data-makes')))) {
      expect(makes!.split('|')).toContain('smartwatches');
    }
  });

  test('a picked filter shows as a pill beside the search text, and its × takes it off', async ({ page }) => {
    const total = await allRows(page, 'brands').count();
    await filter(page, 'segment', 'haute');
    await expect(pills(page)).toHaveCount(1);
    await expect(pills(page)).toContainText('Segment:');
    await expect(pills(page)).toContainText(/haute/i);
    const haute = await visibleRows(page, 'brands').count();
    expect(haute).toBeLessThan(total);

    // Text still narrows the list alongside the pill.
    await page.getByPlaceholder('Search brands and product lines').fill('patek');
    await expect(visibleRows(page, 'brands')).toHaveCount(1);

    await page.getByRole('button', { name: 'Remove Segment filter' }).click();
    await expect(pills(page)).toHaveCount(0);
    await expect(visibleRows(page, 'brands')).toContainText(['Patek Philippe']);
  });

  test('picking another value of the same filter replaces its pill', async ({ page }) => {
    await filter(page, 'segment', 'haute');
    await filter(page, 'segment', 'luxury');
    await expect(pills(page)).toHaveCount(1);
    await expect(pills(page)).toContainText(/luxury/i);
    expect(new Set(await visibleRows(page, 'brands').evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-segment'))))).toEqual(new Set(['luxury']));
  });

  test('Backspace in an empty search box takes off the last pill', async ({ page }) => {
    await filter(page, 'segment', 'haute');
    await filter(page, 'makes', 'mechanical-watches');
    await expect(pills(page)).toHaveCount(2);
    await page.getByPlaceholder('Search brands and product lines').press('Backspace');
    await expect(pills(page)).toHaveCount(1);
    await expect(pills(page)).toContainText('Segment:');
  });

  test('Escape closes the Filter menu', async ({ page }) => {
    await page.locator('.filter-button').click();
    await expect(page.locator('.picker .menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.picker .menu')).toBeHidden();
    await expect(page.locator('.filter-button')).toBeFocused();
  });

  test('the search box, Filter button and count sit on one line', async ({ page }) => {
    const tops = await Promise.all(
      ['.search', '.filter-button', '[data-count]'].map(async (selector) => {
        const box = (await page.locator(selector).boundingBox())!;
        return box.y + box.height / 2;
      }),
    );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
  });

  test('clear filters resets everything', async ({ page }) => {
    const total = await allRows(page, 'brands').count();
    await page.getByPlaceholder('Search brands and product lines').fill('omega');
    await filter(page, 'segment', 'luxury');
    await clear(page).click();
    await expect(visibleRows(page, 'brands')).toHaveCount(total);
    await expect(page.getByPlaceholder('Search brands and product lines')).toHaveValue('');
    await expect(pills(page)).toHaveCount(0);
    await expect(clear(page)).toBeHidden();
  });

  test('says so when nothing matches', async ({ page }) => {
    const empty = page.getByText('Nothing matches these filters.');
    await expect(empty).toBeHidden();
    await page.getByPlaceholder('Search brands and product lines').fill('zzzz-no-such-brand');
    await expect(visibleRows(page, 'brands')).toHaveCount(0);
    await expect(empty).toBeVisible();
  });
});

test.describe('References filters', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('references/');
  });

  test('search matches a model number', async ({ page }) => {
    await page.getByPlaceholder('Search references, nicknames and model numbers').fill('A2999');
    const rows = visibleRows(page, 'references');
    expect(await rows.count()).toBeGreaterThan(0);
    for (const reference of await rows.locator('strong').allTextContents()) expect(reference).toContain('Series 10, 46 mm');
  });

  test('brand filter matches a whole brand name', async ({ page }) => {
    await filter(page, 'brand', 'Rolex');
    const rows = visibleRows(page, 'references');
    expect(await rows.count()).toBeGreaterThan(0);
    expect(new Set(await field(rows, 'brand'))).toEqual(new Set(['Rolex']));
  });

  test('a long list of values narrows as you type, and Enter picks the first left', async ({ page }) => {
    await page.locator('.filter-button').click();
    await page.locator('.menu .item[data-name="brand"]').click();
    await page.getByPlaceholder('Find brand').fill('rolex');
    await page.getByPlaceholder('Find brand').press('Enter');
    await expect(pills(page)).toContainText('Rolex');
    expect(new Set(await field(visibleRows(page, 'references'), 'brand'))).toEqual(new Set(['Rolex']));
  });

  test('metal filter matches a reference made of several metals', async ({ page }) => {
    await filter(page, 'metal', 'yellow-gold');
    const metals = await field(visibleRows(page, 'references'), 'metal');
    expect(metals.length).toBeGreaterThan(0);
    for (const metal of metals) expect(metal.split('|')).toContain('yellow-gold');
    // The two-tone Submariner is steel and yellow gold, so it must be among them.
    expect(metals).toContain('steel|yellow-gold');
  });
});

test.describe('Ownership groups filters', () => {
  const cards = (page: Page) => page.locator('#group-cards .card:not([hidden])');

  test.beforeEach(async ({ page }) => {
    await page.goto('ownership-groups/');
  });

  test('narrows the cards and their brands', async ({ page }) => {
    const allCards = await cards(page).count();
    await filter(page, 'segment', 'haute');
    // Each card left showing holds only matching brands.
    expect(await cards(page).count()).toBeLessThan(allCards);
    const shown = await page.locator('#group-cards [data-q]:not([hidden])').evaluateAll((tiles) => tiles.map((tile) => (tile as HTMLElement).dataset.segment));
    expect(new Set(shown)).toEqual(new Set(['haute']));
    await expect(count(page)).toContainText(' of ');
    await clear(page).click();
    await expect(cards(page)).toHaveCount(allCards);
  });

  test('searches by group name as well as brand name', async ({ page }) => {
    await page.getByPlaceholder('Search groups and brands').fill('swatch group');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toHaveAttribute('data-group', 'swatch-group');
  });
});

test.describe('Gender filter', () => {
  // Searched for, since a long list has only its first matches in the page.
  const row = async (page: Page, ref: string) => {
    await page.getByPlaceholder('Search references').fill(ref);
    return page.locator('#references li', { hasText: ref });
  };

  test("women's shows women's and unisex references, not men's", async ({ page }) => {
    await page.goto('references/');
    await filter(page, 'gender', 'women');
    await expect(await row(page, 'T058.009.11.031.00')).toHaveCount(1); // Tissot Lovely Round: women's
    await expect(await row(page, 'T137.207.11.041.00')).toHaveCount(1); // Tissot PRX 35mm: unisex
    await expect(await row(page, 'T137.407.11.041.00')).toHaveCount(0); // Tissot PRX 40mm: men's
  });

  test('unisex shows only unisex references', async ({ page }) => {
    await page.goto('references/');
    await filter(page, 'gender', 'unisex');
    await expect(await row(page, 'T137.207.11.041.00')).toHaveCount(1);
    await expect(await row(page, 'T058.009.11.031.00')).toHaveCount(0);
    await expect(await row(page, 'T137.407.11.041.00')).toHaveCount(0);
  });

  test('a model shows its references\' gender', async ({ page }) => {
    await page.goto('brands/tissot/lovely/lovely-round/compare/');
    await expect(page.locator('table').first()).toContainText("Women's");
  });
});

test.describe('A long list', () => {
  const tiles = (page: Page) => page.locator('#references > li');
  const total = async (page: Page) => Number((await count(page).textContent())!.match(/(\d+) references/)![1]);

  test.beforeEach(async ({ page }) => {
    await page.goto('references/');
  });

  test('starts with some of its tiles and adds more on the way down', async ({ page }) => {
    const started = await tiles(page).count();
    expect(started).toBeLessThan(await total(page));
    await page.locator('[data-scroller]').evaluate((box) => box.scrollTo({ top: box.scrollHeight }));
    await expect.poll(() => tiles(page).count()).toBeGreaterThan(started);
    // Tiles added are like those the page came with.
    const parts = (at: number) =>
      tiles(page).nth(at).evaluate((tile) =>
        [tile, ...tile.querySelectorAll('a, .frame, .label, strong')].map((part) => {
          const { display, border, padding, fontSize, contentVisibility } = getComputedStyle(part);
          return [display, border, padding, fontSize, contentVisibility];
        }),
      );
    expect(await parts(started)).toEqual(await parts(0));
    await expect(tiles(page).nth(started).locator('a')).toHaveAttribute('href', /^\/brands\/.+/);
  });

  test('scrolls through to its last tile, each once', async ({ page }) => {
    const all = await total(page);
    await expect
      .poll(async () => {
        await page.locator('[data-scroller]').evaluate((box) => box.scrollTo({ top: box.scrollHeight }));
        return tiles(page).count();
      }, { timeout: 25_000, intervals: [50] })
      .toBe(all);
    const links = await tiles(page).locator('a').evaluateAll((every) => every.map((link) => link.getAttribute('href')));
    expect(new Set(links).size).toBe(all);
  });

  test('finds a tile not yet in the page, and comes back whole when cleared', async ({ page }) => {
    const started = await tiles(page).count();
    const all = await total(page);
    await expect(tiles(page).filter({ hasText: 'T137.407.11.041.00' })).toHaveCount(0);
    await page.getByPlaceholder('Search references').fill('T137.407.11.041.00');
    await expect(tiles(page)).toHaveCount(1);
    await expect(count(page)).toHaveText(`1 of ${all} references`);
    await clear(page).click();
    await expect(tiles(page)).toHaveCount(started);
    await expect(count(page)).toHaveText(`${all} references`);
  });

  test('keeps the picked country on the links of tiles added later', async ({ page }) => {
    await page.goto('references/?country=Japan');
    const started = await tiles(page).count();
    await page.locator('[data-scroller]').evaluate((box) => box.scrollTo({ top: box.scrollHeight }));
    await expect.poll(() => tiles(page).count()).toBeGreaterThan(started);
    expect(new Set(await field(tiles(page), 'origin'))).toEqual(new Set(['Japan']));
    await expect(tiles(page).last().locator('a')).toHaveAttribute('href', /\?country=Japan$/);
  });
});
