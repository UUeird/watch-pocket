import { expect, test, type Page } from '@playwright/test';

// A model's Compare table scrolls both ways in its own box: the column labels stay at the box's top, and each
// reference's number at its left.
const geometry = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector<HTMLElement>('.compare [data-scroller]')!;
    const table = box.querySelector('table')!;
    return {
      box: box.getBoundingClientRect().toJSON() as DOMRect,
      table: table.getBoundingClientRect().toJSON() as DOMRect,
      labels: table.tHead!.rows[0].cells[2].getBoundingClientRect().top,
      ref: table.tBodies[0].rows[3].querySelector('.ref')!.getBoundingClientRect().left,
      pageScrolls: document.documentElement.scrollHeight > innerHeight,
    };
  });
const scroll = (page: Page, top: number, left: number) =>
  page.evaluate(([y, x]) => document.querySelector('.compare [data-scroller]')!.scrollTo(x, y), [top, left]);

test.describe('A wide Compare table', () => {
  test.use({ viewport: { width: 700, height: 600 } });

  test.beforeEach(async ({ page }) => {
    await page.goto('brands/rolex/cosmograph-daytona/cosmograph-daytona/compare/');
  });

  test('scrolls inside the frames, not with the page', async ({ page }) => {
    const g = await geometry(page);
    expect(g.pageScrolls).toBe(false);
    expect(g.table.width).toBeGreaterThan(g.box.width);
    expect(g.table.height).toBeGreaterThan(g.box.height);
  });

  test('keeps its column labels at the top', async ({ page }) => {
    await scroll(page, 200, 0);
    const g = await geometry(page);
    expect(g.table.top).toBeLessThan(g.box.top - 100);
    expect(Math.abs(g.labels - g.box.top)).toBeLessThan(2);
  });

  test("keeps each reference's number at the left", async ({ page }) => {
    await scroll(page, 0, 300);
    const g = await geometry(page);
    expect(Math.abs(g.ref - g.box.left)).toBeLessThan(2);
  });
});
