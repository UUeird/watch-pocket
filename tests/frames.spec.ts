import { expect, test, type Page } from '@playwright/test';

// The nested frames are the site's navigation: each page sits inside a frame for everything that holds it, with a tab
// for each and tabs for what it holds (src/components/Frames.astro).
const nav = (page: Page) => page.getByRole('navigation', { name: 'Catalog' });
const heads = (page: Page) => nav(page).locator('.head .name');
const tab = (page: Page, name: string) => nav(page).locator('.tab', { hasText: name });

test.describe('The frames', () => {
  test.use({ viewport: { width: 1400, height: 850 } });

  test('open at home on the brands, with every level a tab', async ({ page }) => {
    await page.goto('');
    await expect(nav(page).locator('.tab')).toHaveText([/^Groups/, /^Brands/, /^Lines/, /^Models/, /^References/, /^Movements/, /^Charts/]);
    await expect(nav(page).locator('.tab[aria-current]')).toContainText('Brands');
    await expect(page.locator('#brands > li').first()).toBeVisible();
  });

  test("draw a group's frame only around what a group holds", async ({ page }) => {
    const frames = () => page.locator('[data-frames] :is(.nest, .panel)').evaluateAll((all) => all.map((each) => (each as HTMLElement).dataset.level));
    // Most brands are independent, so over the whole catalog Groups stands beside Brands.
    for (const [path, levels] of [
      ['', ['brands']],
      ['ownership-groups/', ['groups']],
      ['references/', ['brands', 'lines', 'models', 'references']],
      ['movements/', ['brands', 'movements']],
      ['ownership-groups/swatch-group/', ['groups', 'brands']],
      ['brands/omega/', ['groups', 'brands', 'lines']],
    ] as const) {
      await page.goto(path);
      expect(await frames(), path).toEqual(levels);
    }
  });

  test('name everything that holds a reference, each a way back up', async ({ page }) => {
    await page.goto('brands/omega/speedmaster/moonwatch-professional/311-30-42-30-01-005/');
    await expect(heads(page)).toHaveText([/Swatch Group/, /Omega/, /Speedmaster/, /Moonwatch Professional/, /311\.30\.42\.30\.01\.005/]);
    await heads(page).filter({ hasText: 'Omega' }).click();
    await expect(page).toHaveURL(/\/brands\/omega\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Omega');
  });

  test("show a brand's own details beside what it holds, whichever tab is open", async ({ page }) => {
    await page.goto('brands/omega/');
    await expect(tab(page, 'Lines')).toHaveAttribute('aria-current', 'page');
    await tab(page, 'Movements').click();
    await expect(page).toHaveURL(/\/brands\/omega\/all\/movements\/$/);
    await expect(page.locator('#movements > li').first()).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'About Omega' })).toContainText('Owned by');
  });

  test('pass through a level holding a single item', async ({ page }) => {
    // Apple has one line, Apple Watch, so its page opens on that line's models.
    await page.goto('brands/apple/');
    await expect(nav(page).locator('.tab[aria-current]')).toContainText('Models');
  });

  test('pass through a model with one reference on record, which says so', async ({ page }) => {
    // Tissot's quartz Carson Premium 40mm has one reference; its line has several models.
    await page.goto('brands/tissot/carson/');
    await page.locator('#models a', { hasText: 'Carson Premium 40mm Quartz' }).click();
    await expect(page).toHaveURL(/\/carson-premium-40mm-quartz\/t122-423-11-033-00\/$/);
    await expect(page.locator('.lede')).toContainText('The only Carson Premium 40mm Quartz reference on record');
    // The model is named among the frames but leads nowhere, and its facts and sources are here.
    const model = heads(page).filter({ hasText: 'Carson Premium' });
    await expect(model).toBeVisible();
    await expect(model).not.toHaveAttribute('href');
    await expect(page.locator('.facts')).toContainText('Style');
    await expect(page.locator('.sources')).toBeVisible();
    // The model's old address leads here too.
    await page.goto('brands/tissot/carson/carson-premium-40mm-quartz/');
    await expect(page).toHaveURL(/\/carson-premium-40mm-quartz\/t122-423-11-033-00\/$/);
    // A reference has its model's facts whether or not it is the only one, but says nothing of the sort, and its model is a way back up.
    await page.goto('brands/omega/speedmaster/moonwatch-professional/311-30-42-30-01-005/');
    await expect(page.locator('.lede')).not.toContainText('on record');
    await expect(page.locator('.facts dt', { hasText: 'Style' })).toBeVisible();
    await expect(heads(page).filter({ hasText: 'Moonwatch' })).toHaveAttribute('href', /moonwatch-professional\/$/);
  });

  test('pass through a line with one model on record, whose page carries the facts of the line', async ({ page }) => {
    // Tissot's Visodate line has one model, with several references.
    for (const path of ['brands/tissot/visodate/', 'brands/tissot/visodate/all/models/']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/visodate\/visodate-39mm-powermatic-80\/$/);
    }
    await expect(heads(page).filter({ hasText: /^\s*Visodate\s*$/ })).not.toHaveAttribute('href');
    await expect(page.locator('.strip')).toContainText('the only Visodate model on record');
    await expect(page.locator('.strip')).toContainText('A classic dress watch');
    // Citizen's Regent has one model with one reference, so its address goes all the way.
    await page.goto('brands/citizen/regent/');
    await expect(page.locator('.lede')).toContainText('The only Regent reference on record');
    await expect(page).toHaveURL(/\/regent\/regent\/[^/]+\/$/);
  });

  test('join each tab to its own frame with no gap', async ({ page }) => {
    await page.goto('brands/omega/speedmaster/moonwatch-professional/');
    const gaps = await page.evaluate(() => {
      const frames = [...document.querySelectorAll('[data-frames] .nest, [data-frames] .panel')];
      const tabs = [...document.querySelectorAll('[data-frames] .head, [data-frames] .tab.open')];
      return tabs.map((each, index) => each.getBoundingClientRect().bottom - frames[index].getBoundingClientRect().top);
    });
    expect(gaps).toHaveLength(5);
    for (const gap of gaps) expect(gap).toBeCloseTo(2, 0);
  });

  test('fill the window, so only their contents scroll', async ({ page }) => {
    for (const path of ['', 'ownership-groups/swatch-group/', 'brands/richard-mille/rm-67/rm-67-02/', 'countries/switzerland/']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), path).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('The Country chip', () => {
  test.use({ viewport: { width: 1400, height: 850 } });
  const chip = (page: Page) => page.locator('[data-country-chip]');

  test('narrows every list that crosses brands, and stays on between them', async ({ page }) => {
    await page.goto('');
    const all = await page.locator('#brands > li').count();
    await chip(page).getByRole('button', { name: 'All countries' }).click();
    await page.getByPlaceholder('Find a country').fill('jap');
    await page.keyboard.press('Enter');
    await expect(chip(page).locator('.face')).toContainText('Japan');
    await expect(page).toHaveURL(/country=Japan/);
    const shown = await page.locator('#brands > li:not([hidden])').count();
    expect(shown).toBeGreaterThan(5);
    expect(shown).toBeLessThan(all);
    await expect(tab(page, 'Brands').locator('.n')).toHaveText(String(shown));

    // The next tab opens narrowed, to as many as its tab said.
    const lines = Number((await tab(page, 'Lines').locator('.n').textContent())!.replace(',', ''));
    await tab(page, 'Lines').click();
    await expect(page).toHaveURL(/\/lines\/\?country=Japan/);
    await expect(page.locator('#lines > li:not([hidden])')).toHaveCount(lines);

    await page.getByRole('button', { name: 'Show every country' }).click();
    await expect(page).toHaveURL(/\/lines\/$/);
    await expect(page.locator('#lines > li[hidden]')).toHaveCount(0);
  });

  test("is kept when going into a brand and back out", async ({ page }) => {
    await page.goto('brands/?country=Japan');
    await page.locator('#brands .name', { hasText: 'Casio' }).click();
    await expect(heads(page).last()).toHaveText(/Casio/);
    const out = nav(page).getByRole('link', { name: '‹ All' });
    await expect(out).toHaveAttribute('href', /country=Japan/);
    await out.click();
    await expect(chip(page).locator('.face')).toContainText('Japan');
  });

  test('closes on Escape', async ({ page }) => {
    await page.goto('');
    await chip(page).locator('.face').click();
    await expect(chip(page).getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(chip(page).getByRole('dialog')).toBeHidden();
    await expect(chip(page).locator('.face')).toBeFocused();
  });
});

test.describe('The frames on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  const chip = (page: Page) => page.locator('[data-country-chip]');

  test('name the levels on one line', async ({ page }) => {
    await page.goto('brands/omega/');
    const [group, brand] = await Promise.all([0, 1].map(async (index) => (await nav(page).locator('.head').nth(index).boundingBox())!));
    expect(brand.y).toBe(group.y);
    expect(brand.x).toBeGreaterThan(group.x + group.width - 1);
    // Each says what kind of thing it is.
    await expect(nav(page).locator('.head .level')).toHaveText(['Group', 'Brand']);
    for (const level of await nav(page).locator('.head .level').all()) await expect(level).toBeVisible();
  });

  test('open the details in a sheet over the grid, which closes every way a sheet does', async ({ page }) => {
    await page.goto('brands/omega/');
    const about = page.getByRole('button', { name: 'About Omega' });
    const sheet = page.getByRole('dialog', { name: 'About Omega' });
    const grid = (await page.locator('#lines').boundingBox())!;
    const settled = () => sheet.evaluate((each) => Promise.all(each.getAnimations().map((animation) => animation.finished)));
    await expect(page.getByText('Owned by')).toBeHidden();

    const closings = [
      () => sheet.getByRole('button', { name: 'Close' }).click(),
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(195, 30),
      async () => {
        const top = (await sheet.boundingBox())!.y + 20;
        await page.mouse.move(195, top);
        await page.mouse.down();
        await page.mouse.move(195, top + 150, { steps: 4 });
        await page.mouse.up();
      },
    ];
    for (const close of closings) {
      await about.click();
      await expect(sheet.getByText('Owned by')).toBeVisible();
      await settled();
      const box = (await sheet.boundingBox())!;
      expect(box.y + box.height).toBeCloseTo(800, 0);
      expect(box.y).toBeGreaterThan(100);
      // The grid stays as it was behind it.
      expect(await page.locator('#lines').boundingBox()).toEqual(grid);
      await close();
      await expect(sheet).toBeHidden();
      await expect(about).toBeFocused();
    }
  });

  test("fold a line's or model's facts into a bar, leaving the grid the room", async ({ page }) => {
    for (const [path, name, fact] of [
      ['brands/studio-underd0g/01series/01series-chronograph/', '01Series Chronograph', 'the only 01Series model on record'],
      ['brands/omega/seamaster/', 'Seamaster', 'Product line'],
    ]) {
      await page.goto(path);
      const sheet = page.getByRole('dialog', { name: `About ${name}` });
      await expect(page.getByText(fact)).toBeHidden();
      const panel = (await page.locator('[data-frames] .panel').boundingBox())!;
      expect(panel.width, path).toBe(374);
      expect(panel.height, path).toBeGreaterThan(520);
      await page.getByRole('button', { name: `About ${name}` }).click();
      await expect(sheet.getByText(fact)).toBeVisible();
      await expect(sheet.getByRole('heading', { name })).toBeVisible();
      await page.setViewportSize({ width: 1400, height: 850 });
      await expect(sheet).toBeHidden();
      await expect(page.getByText(fact)).toBeVisible();
      await page.setViewportSize({ width: 390, height: 800 });
    }
  });

  test('put the details back beside the grid when the window widens', async ({ page }) => {
    await page.goto('brands/omega/');
    await page.getByRole('button', { name: 'About Omega' }).click();
    await page.setViewportSize({ width: 1400, height: 850 });
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('complementary', { name: 'About Omega' }).getByText('Owned by')).toBeVisible();
  });

  test('leave most of the window to the grid, however deep the page', async ({ page }) => {
    await page.goto('brands/omega/seamaster/diver-300m/');
    expect((await page.locator('#references').boundingBox())!.y).toBeLessThan(260);
    // The page's own name is in view at the end of the line.
    await expect(heads(page).last()).toBeInViewport({ ratio: 1 });
  });

  test('fade a line of tabs or names at the ends with more past them', async ({ page }) => {
    const tabs = nav(page).locator('.tabs');
    await page.goto('ownership-groups/');
    await expect(tabs).toHaveClass(/more-right/);
    await expect(tabs).not.toHaveClass(/more-left/);
    await tabs.evaluate((line) => line.scrollTo({ left: line.scrollWidth }));
    await expect(tabs).toHaveClass(/more-left/);
    await expect(tabs).not.toHaveClass(/more-right/);
    // A deep page's line of names starts at its end; a short one fits, and has no fade.
    await page.goto('brands/omega/speedmaster/moonwatch-professional/311-30-42-30-01-005/');
    await expect(nav(page).locator('.path')).toHaveClass(/more-left/);
    await page.goto('ownership-groups/swatch-group/');
    await expect(nav(page).locator('.path')).not.toHaveClass(/more-/);
  });

  test('have tabs tall enough to tap, the open one joined to its panel', async ({ page }) => {
    for (const path of ['', 'ownership-groups/', 'chart/', 'brands/omega/seamaster/diver-300m/']) {
      await page.goto(path);
      for (const each of await nav(page).locator('.tab').all()) expect((await each.boundingBox())!.height, path).toBeGreaterThanOrEqual(40);
      const open = (await nav(page).locator('.tab.open').boundingBox())!;
      const panel = (await page.locator('[data-frames] .panel').boundingBox())!;
      expect(open.y + open.height - panel.y, path).toBeCloseTo(2, 0);
    }
  });

  test('put the Country chip beside the Filter button, back in the tabs when the window widens', async ({ page }) => {
    await page.goto('');
    const [button, face] = await Promise.all([page.locator('.filter-button'), chip(page)].map(async (each) => (await each.boundingBox())!));
    expect(face.y).toBeCloseTo(button.y, 0);
    await chip(page).locator('.face').click();
    const menu = (await chip(page).getByRole('dialog').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    await page.locator('[data-country-chip] .option[data-country="Japan"]').click();
    await expect(page).toHaveURL(/country=Japan/);
    await expect(page.locator('#brands > li:not([hidden])').first()).toHaveAttribute('data-origin', 'Japan');
    await page.setViewportSize({ width: 1400, height: 850 });
    await expect(nav(page).locator('[data-country-chip]')).toContainText('Japan');
  });

  test('never scroll the page sideways', async ({ page }) => {
    for (const path of ['', 'ownership-groups/', 'brands/omega/', 'brands/rolex/gmt-master-ii/gmt-master-ii/16710/', 'countries/japan/', 'chart/']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('The frames at any width', () => {
  // The widths where the layout gives up a label or stacks, and between them.
  for (const width of [390, 641, 720, 899, 901, 980, 1081, 1241]) {
    test(`keep every tab in the window and every name readable at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ['references/?country=Japan', 'ownership-groups/swatch-group/', 'brands/omega/', 'brands/omega/seamaster/diver-300m/']) {
        await page.goto(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
        for (const name of await heads(page).all()) expect((await name.boundingBox())!.width, path).toBeGreaterThan(34);
        for (const level of await nav(page).locator('.head .level').all()) await expect(level, path).toBeVisible();
        // The chip never sits on a tab.
        const clash = await page.evaluate(() => {
          const chip = document.querySelector('[data-country-chip]')?.getBoundingClientRect();
          return [...document.querySelectorAll('[data-frames] .tab')].some((each) => {
            const box = each.getBoundingClientRect();
            return chip !== undefined && chip.left < box.right && chip.right > box.left && chip.top < box.bottom && chip.bottom > box.top;
          });
        });
        expect(clash, path).toBe(false);
      }
    });
  }
});
