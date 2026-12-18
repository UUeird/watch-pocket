// Renders SVG files into one contact sheet, so the designer agent (or anyone) can check a mark or icon at the sizes
// it will really be seen at, on the site's light and dark backgrounds, before it goes up for review.
//
//   node scripts/design/render-svg.mjs <out.png> <a.svg> [b.svg …] [--sizes 16,24,48,128] [--wide]
//
// Sizes are the square cell each SVG is fitted into. With --wide (for wordmarks and other wide art) they are heights
// instead, and each SVG keeps its own width.
//
// Each SVG gets one row: every size on the light background (--bg #faf9f6), then every size on the dark one
// (#151412). The SVG is inlined, so `currentColor` takes the site's text color in each scheme.

import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const sizesAt = args.indexOf('--sizes');
const sizes = sizesAt >= 0 ? args.splice(sizesAt, 2)[1].split(',').map(Number) : [16, 24, 48, 128];
const wideAt = args.indexOf("--wide");
const wide = wideAt >= 0 && Boolean(args.splice(wideAt, 1));
const [out, ...files] = args;
if (!out || !files.length) {
  console.error('usage: node scripts/design/render-svg.mjs <out.png> <a.svg> [b.svg …] [--sizes 16,24,48,128]');
  process.exit(1);
}

const schemes = [
  { name: 'light', bg: '#faf9f6', text: '#1c1b19' },
  { name: 'dark', bg: '#151412', text: '#ece9e2' },
];

const cell = (svg, size) =>
  `<div class="cell"><div style="${wide ? "" : `width:${size}px;`}height:${size}px">${svg}</div><small>${size}</small></div>`;

const rows = files
  .map((file) => {
    const svg = readFileSync(file, 'utf8').replace(/<\?xml[^>]*>/, '');
    const halves = schemes
      .map(
        ({ name, bg, text }) =>
          `<div class="half" style="background:${bg};color:${text}">${sizes.map((s) => cell(svg, s)).join('')}<em>${name}</em></div>`,
      )
      .join('');
    return `<div class="row"><b>${basename(file)}</b><div class="halves">${halves}</div></div>`;
  })
  .join('');

const html = `<!doctype html><style>
  body { margin: 0; font: 12px system-ui, sans-serif; background: #888; }
  .row { padding: 8px; } .row b { display: block; margin-bottom: 4px; }
  .halves { display: flex; gap: 8px; }
  .half { display: flex; align-items: flex-end; gap: 16px; padding: 16px; }
  .cell { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .cell svg { width: 100%; height: 100%; display: block; }
  .wide .cell svg { width: auto; }
  small, em { opacity: .6; }
</style><main class="${wide ? "wide" : ""}" style="display:inline-block">${rows}</main>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
await page.setContent(html);
await page.locator("main").screenshot({ path: out });
await browser.close();
console.log(out);
