// For brands and groups with a website but no logo, finds the logo in the header of their own site, for review.
// It changes no data. Each site is opened in a headless browser, since many draw their header with JavaScript.
//
//   node scripts/logo-sweep/find-site-logos.mjs                 # every brand and group with a website and no logo
//   node scripts/logo-sweep/find-site-logos.mjs breitling orient  # just these ids
//
// A candidate is a visible image or inline SVG near the top of the page that says it is the logo: "logo" in its own
// or an ancestor's class, id, alt, title, aria-label or file name, or a link to the home page. Each is saved as the
// site serves it (an image file) or as the page draws it (an inline SVG, with the colors the page's CSS gives it
// written in, and any <use> of a sprite symbol inlined), with a screenshot of how it looks on the page. Where none
// is found the og:image is offered instead, marked as such: it is often a photo rather than the logo.
//
// Out: scripts/out/site-logos/<id>/ (files and screenshots) and scripts/out/site-logos.json. Sites that refuse
// (an HTTP 4xx/5xx, or a page that fails to load) are listed under `refused` and left alone.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { load } from '../lib/data.mjs';
import { extensionOf, serializeSvg } from './site-page.mjs';

// Brand ids to visit (all without a logo when none), and options for a retry of sites that failed:
//   --out <file>  write the results there instead of scripts/out/site-logos.json
//   --http1       connect over HTTP/1.1, for servers whose HTTP/2 breaks off
//   --any-cert    read pages whose certificate has expired or uses an outdated cipher
//   --headed      for sites that refuse a headless browser: open them one at a time in a visible window of the
//                 installed Chrome (its profile kept in scripts/out/chrome-profile), with Sam there to click through
//                 a bot check or cookie wall. Each site gets up to two minutes to show a logo.
const args = process.argv.slice(2);
const option = (name) => args.includes(name);
const outFile = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'scripts/out/site-logos.json';
const only = args.filter((arg, index) => !arg.startsWith('--') && args[index - 1] !== '--out');
const outDir = 'scripts/out/site-logos';
const targets = [...load('brands'), ...load('groups')]
  .filter(({ data }) => data.website && !data.logo)
  .filter(({ id }) => only.length === 0 || only.includes(id))
  .map(({ collection, id, data }) => ({ collection, id, name: data.name, website: data.website }));

// Runs in the page: the likely logos, best first, each tagged so it can be found again.
function findLogos() {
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
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width >= 24 && box.height >= 10 && box.top < 260 && box.bottom > 0 && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.1;
  };
  const found = [];
  for (const el of document.querySelectorAll('img, svg, picture img')) {
    if (el.closest('svg') && el.closest('svg') !== el) continue;
    if (!visible(el)) continue;
    let score = 0;
    let reason = [];
    let node = el;
    for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
      if (hint.test(describe(node))) {
        score += depth === 0 ? 4 : 3 - Math.min(depth, 2) * 0.5;
        reason.push(depth === 0 ? 'named logo' : 'inside an element named logo');
        break;
      }
    }
    if (homeLink(el)) {
      score += 2;
      reason.push('links home');
    }
    if (el.closest('header, [role=banner], nav')) {
      score += 1;
      reason.push('in the header');
    }
    const box = el.getBoundingClientRect();
    if (box.width > 600 || box.height > 220) score -= 3;
    if (box.width < 40 && box.height < 40) score -= 1;
    if (score < 3) continue;
    const tag = `logo-${found.length}`;
    el.setAttribute('data-site-logo', tag);
    found.push({ tag, kind: el.tagName.toLowerCase() === 'svg' ? 'svg' : 'img', src: el.currentSrc || el.src || null, score, reason: reason.join(', '), width: Math.round(box.width), height: Math.round(box.height), top: Math.round(box.top) });
  }
  // A logo drawn as a CSS background, on an element that says it's the logo.
  for (const el of document.querySelectorAll('a, div, span, h1, p')) {
    const image = getComputedStyle(el).backgroundImage;
    const url = /url\(["']?([^"')]+)["']?\)/.exec(image)?.[1];
    if (!url || !hint.test(describe(el)) || !visible(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.width > 600 || box.height > 220) continue;
    const tag = `logo-${found.length}`;
    el.setAttribute('data-site-logo', tag);
    found.push({ tag, kind: 'img', src: new URL(url, location.href).href, score: 4 + (homeLink(el) ? 2 : 0), reason: 'CSS background of an element named logo', width: Math.round(box.width), height: Math.round(box.height), top: Math.round(box.top) });
  }
  found.sort((a, b) => b.score - a.score || a.top - b.top);
  // The same image twice (a header and a sticky copy) counts once.
  const seen = new Set();
  return found.filter((item) => {
    const key = item.src ?? item.tag;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

const results = [];
const refused = [];
const headed = option('--headed');
const browser = headed ? null : await chromium.launch({ args: option('--http1') ? ['--disable-http2'] : [] });
const context = headed
  ? await chromium.launchPersistentContext('scripts/out/chrome-profile', { channel: 'chrome', headless: false, viewport: { width: 1280, height: 900 }, locale: 'en-US', ignoreHTTPSErrors: option('--any-cert') })
  : await browser.newContext({
      ignoreHTTPSErrors: option('--any-cert'),
      viewport: { width: 1280, height: 900 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      locale: 'en-US',
    });

async function visit(target) {
  const dir = join(outDir, target.id);
  const page = await context.newPage();
  // A page that never settles (a script that blocks the tab) is given up on after three minutes.
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    page.close().catch(() => {});
  }, 180000);
  if (headed) console.log(`${target.id}: ${target.website}`);
  try {
    const response = await page.goto(target.website, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const status = response?.status() ?? 0;
    if (status >= 400 && !headed) {
      refused.push({ ...target, reason: `HTTP ${status}` });
      return;
    }
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    let found = await page.evaluate(findLogos).catch(() => []);
    // In a visible window, a bot check or cookie wall may stand in front of the site: wait while Sam clicks through.
    if (headed && found.length === 0) {
      console.log(`${target.id}: waiting up to 2 minutes; click through any check in the Chrome window`);
      for (let waited = 0; waited < 120000 && found.length === 0; waited += 3000) {
        await page.waitForTimeout(3000);
        found = await page.evaluate(findLogos).catch(() => []);
      }
    }
    const page_url = page.url();
    // Whether the page names the brand anywhere: a parked domain or a namesake's site won't.
    const squash = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const pageText = squash(await page.evaluate(() => `${document.title} ${document.body?.innerText?.slice(0, 20000) ?? ''} ${[...document.querySelectorAll('img[alt]')].map((img) => img.alt).join(' ')}`));
    const named = pageText.includes(squash(target.name)) || pageText.includes(squash(target.id));
    const title = await page.title().catch(() => '');
    const candidates = [];
    mkdirSync(dir, { recursive: true });
    for (const [index, item] of found.entries()) {
      const handle = page.locator(`[data-site-logo="${item.tag}"]`).first();
      const shot = join(dir, `${index}-shot.png`);
      await handle.screenshot({ path: shot, timeout: 5000 }).catch(() => {});
      let file = null;
      if (item.kind === 'svg') {
        const svg = await page.evaluate(serializeSvg, item.tag).catch(() => null);
        if (svg) writeFileSync((file = join(dir, `${index}.svg`)), svg + '\n');
      } else if (item.src && !item.src.startsWith('data:')) {
        const got = await page.request.get(item.src, { timeout: 15000 }).catch(() => null);
        const ext = got?.ok() ? extensionOf(got.headers()['content-type'] ?? '', item.src) : null;
        if (ext) writeFileSync((file = join(dir, `${index}.${ext}`)), await got.body());
      } else if (item.src?.startsWith('data:image/')) {
        const [, type, data] = /^data:image\/([a-z+]+)[^,]*?(?:;base64)?,(.*)$/s.exec(item.src) ?? [];
        const ext = extensionOf(type ?? '', '');
        if (ext) writeFileSync((file = join(dir, `${index}.${ext}`)), item.src.includes(';base64,') ? Buffer.from(data, 'base64') : decodeURIComponent(data));
      }
      candidates.push({ file, shot, kind: item.kind, src: item.src, score: item.score, reason: item.reason, size: [item.width, item.height] });
    }
    if (candidates.length === 0) {
      const og = await page.locator('meta[property="og:image"]').first().getAttribute('content', { timeout: 1000 }).catch(() => null);
      if (og) {
        const url = new URL(og, page_url).href;
        const got = await page.request.get(url, { timeout: 15000 }).catch(() => null);
        const ext = got?.ok() ? extensionOf(got.headers()['content-type'] ?? '', url) : null;
        if (ext) {
          const file = join(dir, `og.${ext}`);
          writeFileSync(file, await got.body());
          candidates.push({ file, shot: null, kind: 'og:image', src: url, score: 0, reason: 'og:image: no logo found in the header' });
        }
      }
    }
    results.push({ ...target, page: page_url, title, named, candidates });
  } catch (error) {
    refused.push({ ...target, reason: timedOut ? 'gave up after three minutes' : String(error.message ?? error).split('\n')[0].slice(0, 160) });
  } finally {
    clearTimeout(timer);
    await page.close().catch(() => {});
  }
}

// A handful at a time: each is a different site, so no host sees more than one visit at once.
// Writes what has been read so far: after each site in a visible window, where a run may be stopped partway.
function save() {
  const byId = (a, b) => a.id.localeCompare(b.id);
  writeFileSync(outFile, JSON.stringify({ found: [...results].sort(byId), refused: [...refused].sort(byId) }, null, 2) + '\n');
}

const queue = [...targets];
let done = 0;
await Promise.all(
  Array.from({ length: headed ? 1 : 6 }, async () => {
    while (queue.length > 0) {
      await visit(queue.shift());
      if (headed) save();
      if (++done % 25 === 0) console.log(`${done} of ${targets.length}`);
    }
  }),
);
await (browser ?? context).close();

save();
const withLogo = results.filter((r) => r.candidates.some((c) => c.kind !== 'og:image')).length;
const ogOnly = results.filter((r) => r.candidates.length > 0 && r.candidates.every((c) => c.kind === 'og:image')).length;
console.log(`${targets.length} sites: ${withLogo} with a header logo, ${ogOnly} with only an og:image, ${results.length - withLogo - ogOnly} with nothing, ${refused.length} refused.`);
