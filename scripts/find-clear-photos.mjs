// Finds which of the makers' photos are cut out, with nothing behind the watch, and records it in
// src/data/clear-photos.json. Enlarged, those float over a gray glow; the rest keep a white plate (ModelPhoto.astro).
// The browser can't tell for itself, since it may show another site's image but not read it.
//
//   npm run photos:clear            checks the photos not checked before
//   npm run photos:clear -- --all   checks every photo again
//
// A photo that can't be read is left out, so it keeps its plate and is tried again next time.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { eachPolitely, load, readOfficialPhotos } from './lib/data.mjs';

const file = new URL('../src/data/clear-photos.json', import.meta.url);
const read = () => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return { clear: [], solid: [] };
  }
};
const args = process.argv.slice(2);
const before = read();
const known = new Map([...before.clear.map((src) => [src, true]), ...before.solid.map((src) => [src, false])]);

const references = load('models').flatMap((model) => model.data.references ?? []);
const all = [
  ...new Set([
    ...references.flatMap(({ officialPhoto, officialAngles = [] }) => [officialPhoto, ...officialAngles].filter(Boolean).map(({ src }) => src)),
    ...Object.values(readOfficialPhotos()).map(({ src }) => src),
  ]),
];
const sample = Number(args.find((arg) => arg.startsWith('--sample='))?.slice(9)) || 0;
const todo = all.filter((src) => args.includes('--all') || !known.has(src)).filter((_, index) => !sample || index % sample === 0);

// Where a site makes smaller copies of its images, one is plenty.
const resizers = { 'citizenwatch.widen.net': 'w', 'www.seikowatches.com': 'mw', 'www.tissotwatches.com': 'sw', 'cdn.shopify.com': 'width' };
const small = (src) => {
  const url = new URL(src);
  const parameter = resizers[url.host];
  if (parameter && !url.search) url.searchParams.set(parameter, '200');
  return url;
};

// Cut out: every corner is see-through. A pale shadow drawn in for a white page would show as a smear over the glow, so
// a photo with one counts as solid. Edges are half see-through too, but only a pixel or so deep.
async function examine(bytes) {
  const { data, info } = await sharp(bytes).resize({ width: 200, height: 200, fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const alpha = (x, y) => data[(y * width + x) * channels + 3];
  const corners = [[1, 1], [width - 2, 1], [1, height - 2], [width - 2, height - 2]].every(([x, y]) => alpha(x, y) < 8);
  const faint = (x, y) => alpha(x, y) >= 8 && alpha(x, y) < 200;
  let pale = 0;
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const at = (y * width + x) * channels;
      if ((data[at] + data[at + 1] + data[at + 2]) / 3 < 90) continue;
      if ([[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]].every(([dx, dy]) => faint(x + dx, y + dy))) pale++;
    }
  }
  return { corners, pale: pale / (width * height) };
}
const paleLimit = 0.004;

const failed = [];
let done = 0;
await eachPolitely(todo, async (src) => {
  try {
    const response = await fetch(small(src), { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(String(response.status));
    const { corners, pale } = await examine(Buffer.from(await response.arrayBuffer()));
    known.set(src, corners && pale < paleLimit);
    if (sample) console.log(corners ? 'cut' : 'solid', pale.toFixed(4), src);
  } catch (error) {
    failed.push(`${src}: ${error.message}`);
  }
  if (++done % 250 === 0) console.log(`${done} of ${todo.length}`);
});

if (!sample) {
  const kept = all.filter((src) => known.has(src)).sort();
  writeFileSync(file, `${JSON.stringify({ clear: kept.filter((src) => known.get(src)), solid: kept.filter((src) => !known.get(src)) }, null, 1)}\n`);
  console.log(`${kept.filter((src) => known.get(src)).length} clear, ${kept.filter((src) => !known.get(src)).length} solid`);
}
console.log(`${failed.length} not read`);
for (const line of failed) console.log(`  ${line}`);
