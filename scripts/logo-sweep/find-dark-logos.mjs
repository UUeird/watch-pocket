// For brands and groups whose logo, taken from their own site, is drawn in white (so it needs a dark plate on the
// white page), looks on the same site for the brand's own dark version, for review. It changes no data.
//
//   node scripts/logo-sweep/find-dark-logos.mjs                # every record whose site logo is mostly white
//   node scripts/logo-sweep/find-dark-logos.mjs aera gigandet  # just these ids
//   node scripts/logo-sweep/find-dark-logos.mjs --any vault 96zero  # every logo on these sites, any color
//
// Sites often carry both: a white logo over a dark hero and a dark one the header swaps in once the page scrolls,
// or a dark one in the footer or a menu. Each page is read at the top, scrolled a little (for a sticky header) and at
// the bottom, and every image or inline SVG named logo or linking home is a candidate, shown or hidden. Each is saved
// as the site serves it, or as the page draws it, and kept only if it reads on white by the build's own measure
// (src/lib/logo-tone.ts). Nothing is recolored.
//
// With --any, the given sites are read the same way for every logo they carry, whatever its color, with the og:image
// as well: for brands whose header shows only a symbol, or nothing the first sweep could find.
//
// Out: scripts/out/dark-logos/<id>/ (files, and a screenshot where the logo is on screen) and
// scripts/out/dark-logos.json; with --any, scripts/out/page-logos/ and page-logos.json. Sites that refuse or fail to
// load are listed under `refused`.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { logoTone } from '../../src/lib/logo-tone.ts';
import { load } from '../lib/data.mjs';
import { extensionOf, serializeSvg } from './site-page.mjs';

const any = process.argv.includes('--any');
const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const outDir = any ? 'scripts/out/page-logos' : 'scripts/out/dark-logos';
const outFile = `${outDir}.json`;
if (any && only.length === 0) throw new Error('--any needs the ids of the sites to read.');

// Records with a logo from their own site (credited to the brand, not a free license) that is mostly white, and no
// version for white yet. The page the logo came from is read again, else the website.
const targets = [];
for (const { collection, id, data, file } of [...load('brands'), ...load('groups')]) {
  if (only.length > 0 && !only.includes(id)) continue;
  if (any) {
    if (data.website) targets.push({ collection, id, name: data.name, page: data.website, website: data.website, logo: data.logo ?? null });
    continue;
  }
  if (!data.logo || !data.logoCredit?.license?.startsWith('©')) continue;
  const logoPath = join(file, '..', data.logo);
  if (!existsSync(logoPath)) continue;
  const tone = await logoTone(logoPath);
  if (tone.onWhite || tone.background) continue;
  targets.push({ collection, id, name: data.name, page: data.logoCredit.source, website: data.website, logo: data.logo });
}

// Runs in the page: every image or inline SVG that says it is the logo, wherever it is and whether or not it is
// shown, tagged so it can be found again. Tags carry on from those of an earlier pass.
function findLogos(start) {
  const hint = /logo|brand|site-?title|masthead/i;
  const describe = (el) => [el.id, el.getAttribute('class'), el.getAttribute('alt'), el.getAttribute('title'), el.getAttribute('aria-label'), el.getAttribute('src'), el.getAttribute('href'), el.getAttribute('data-src')].join(' ');
  const homeLink = (el) => {
    const a = el.closest('a[href]');
    if (!a) return false;
    try {
      const url = new URL(a.href, location.href);
      return url.host === location.host && /^\/?([a-z]{2}([-_][a-z]{2})?\/?)?(index\.html?)?$/i.test(url.pathname);
    } catch {
      return false;
    }
  };
  const named = (el) => {
    let node = el;
    for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) if (hint.test(describe(node))) return true;
    return false;
  };
  const found = [];
  const add = (el, item) => {
    const tag = el.getAttribute('data-dark-logo') ?? `logo-${start + found.length}`;
    el.setAttribute('data-dark-logo', tag);
    const box = el.getBoundingClientRect();
    found.push({ tag, ...item, shown: box.width > 0 && box.height > 0 });
  };
  for (const el of document.querySelectorAll('img, svg')) {
    if (el.closest('svg') && el.closest('svg') !== el) continue;
    if (!named(el) && !homeLink(el)) continue;
    if (el.tagName.toLowerCase() === 'svg') add(el, { kind: 'svg', src: null });
    else {
      // Every file the image offers: its srcset may hold another version.
      const srcs = new Set([el.currentSrc, el.src, el.getAttribute('data-src')].filter(Boolean).map((src) => new URL(src, location.href).href));
      const picture = el.closest('picture');
      for (const source of picture ? picture.querySelectorAll('source') : []) {
        for (const part of (source.srcset ?? '').split(',')) if (part.trim()) srcs.add(new URL(part.trim().split(/\s+/)[0], location.href).href);
      }
      for (const src of srcs) add(el, { kind: 'img', src });
    }
  }
  for (const el of document.querySelectorAll('a, div, span, h1, p')) {
    const url = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(el).backgroundImage)?.[1];
    if (url && hint.test(describe(el))) add(el, { kind: 'img', src: new URL(url, location.href).href });
  }
  return found;
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  locale: 'en-US',
});
const results = [];
const refused = [];

async function visit(target) {
  const dir = join(outDir, target.id);
  rmSync(dir, { recursive: true, force: true });
  const page = await context.newPage();
  try {
    const response = await page.goto(target.page ?? target.website, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if ((response?.status() ?? 0) >= 400) {
      refused.push({ ...target, reason: `HTTP ${response.status()}` });
      return;
    }
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    const items = [];
    const seen = new Set();
    // The top of the page, a little way down (a sticky header swaps its logo), and the bottom (the footer's).
    for (const scroll of [0, 600, 'bottom']) {
      if (scroll !== 0) {
        await page.evaluate((to) => window.scrollTo(0, to === 'bottom' ? document.body.scrollHeight : to), scroll).catch(() => {});
        await page.waitForTimeout(1200);
      }
      const found = await page.evaluate(findLogos, items.length).catch(() => []);
      for (const item of found) {
        const key = item.src ?? item.tag;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ ...item, at: scroll });
      }
    }
    mkdirSync(dir, { recursive: true });
    const candidates = [];
    for (const item of items) {
      const index = candidates.length;
      let file = null;
      if (item.kind === 'svg') {
        const svg = await page.evaluate(serializeSvg, item.tag).catch(() => null);
        if (svg) writeFileSync((file = join(dir, `${index}.svg`)), svg + '\n');
      } else if (item.src.startsWith('data:image/')) {
        const [, type, data] = /^data:image\/([a-z+]+)[^,]*?(?:;base64)?,(.*)$/s.exec(item.src) ?? [];
        const ext = extensionOf(type ?? '', '');
        if (ext) writeFileSync((file = join(dir, `${index}.${ext}`)), item.src.includes(';base64,') ? Buffer.from(data, 'base64') : decodeURIComponent(data));
      } else {
        const got = await page.request.get(item.src, { timeout: 15000 }).catch(() => null);
        const ext = got?.ok() ? extensionOf(got.headers()['content-type'] ?? '', item.src) : null;
        if (ext) writeFileSync((file = join(dir, `${index}.${ext}`)), await got.body());
      }
      if (!file) continue;
      // Kept only if it reads on white and brings no background of its own.
      const tone = await logoTone(file).catch(() => null);
      if (!tone || (!any && (!tone.onWhite || tone.background))) {
        rmSync(file);
        continue;
      }
      let shot = null;
      if (item.shown) {
        shot = join(dir, `${index}-shot.png`);
        await page.locator(`[data-dark-logo="${item.tag}"]`).first().screenshot({ path: shot, timeout: 5000 }).catch(() => (shot = null));
      }
      candidates.push({ file, shot, kind: item.kind, src: item.src, shown: item.shown, at: item.at });
    }
    const og = any && (await page.locator('meta[property="og:image"]').first().getAttribute('content', { timeout: 1000 }).catch(() => null));
    if (og) {
      const url = new URL(og, page.url()).href;
      const got = await page.request.get(url, { timeout: 15000 }).catch(() => null);
      const ext = got?.ok() ? extensionOf(got.headers()['content-type'] ?? '', url) : null;
      if (ext) {
        const file = join(dir, `og.${ext}`);
        writeFileSync(file, await got.body());
        candidates.push({ file, shot: null, kind: 'og:image', src: url, shown: false, at: 0 });
      }
    }
    if (candidates.length === 0) rmSync(dir, { recursive: true, force: true });
    results.push({ ...target, read: page.url(), candidates });
  } catch (error) {
    refused.push({ ...target, reason: String(error.message ?? error).split('\n')[0].slice(0, 160) });
  } finally {
    await page.close();
  }
}

// A handful at a time: each is a different site, so no host sees more than one visit at once.
const queue = [...targets];
let done = 0;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length > 0) {
      await visit(queue.shift());
      if (++done % 25 === 0) console.log(`${done} of ${targets.length}`);
    }
  }),
);
await browser.close();

results.sort((a, b) => a.id.localeCompare(b.id));
refused.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(outFile, JSON.stringify({ found: results, refused }, null, 2) + '\n');
const withDark = results.filter((r) => r.candidates.length > 0).length;
console.log(`${targets.length} ${any ? 'sites' : 'white logos'}: ${withDark} with ${any ? 'a logo' : 'a dark version'} on the site, ${results.length - withDark} without, ${refused.length} refused.`);
