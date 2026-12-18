// Cuts the logomark out of brands' logos, for those Sam marked "Cut the logomark out" on the review page's "Check
// site logos" view (collection `siteLogoChecks`, verdict `cutMark`). The symbol is found as the review page finds it:
// rows of ink split by a clear gap (the first row, if compact, is the symbol), or failing that columns (the first, if
// it stands taller than the name's letters). An SVG is cropped by its viewBox, so it stays vector and the mark is
// untouched; a bitmap is cropped to the symbol with a small margin.
//
//   node scripts/logo-sweep/cut-logomarks.mjs <ids.json> [--dry]
//
// <ids.json> is a JSON list of brand ids (groups as `group:<id>`). An entry may instead be `{ "id": …, "box": [x0, y0,
// x1, y1] }`, fractions of the logo's width and height where the symbol sits, for logos the search can't split: the
// symbol is then the ink inside that box. Add `"exact": true` to take the box as it is, for a symbol on a plate or a
// photo, where everything in the box counts as ink. Writes `src/data/logos/<id>-logomark.<ext>`, adds
// `logomark` and a `logomarkCredit` copied from `logoCredit` to the brand's file, and never overwrites either. Lists
// the ones where no symbol was found, to be cut by hand.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import sharp from 'sharp';

const [idsFile, ...flags] = process.argv.slice(2);
const dry = flags.includes('--dry');
const ids = JSON.parse(readFileSync(idsFile, 'utf8'));
const logosDir = 'src/data/logos';

// The symbol's box, as fractions of the image's width and height, or null.
async function findMark(file, region, exact) {
  if (region && exact) return { x: region[0], y: region[1], w: region[2] - region[0], h: region[3] - region[1] };
  const { data, info } = await sharp(file, { density: 300 }).resize(1000, 1000, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (x, y) => [...data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];
  const ink = new Uint8Array(w * h);
  const findInk = (bg) => {
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      ink[i] = bg[3] < 20 ? data[o + 3] > 40 : data[o + 3] > 40 && Math.max(Math.abs(data[o] - bg[0]), Math.abs(data[o + 1] - bg[1]), Math.abs(data[o + 2] - bg[2])) > 40;
    }
  };
  const extent = (x0, y0, x1, y1) => {
    let a = x1, b = y1, c = x0, e = y0, any = false;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ink[y * w + x]) { any = true; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x + 1); e = Math.max(e, y + 1); }
    return any ? { x0: a, y0: b, x1: c, y1: e } : null;
  };
  // The background is a transparent corner where there is one, as a mark may run into a corner (Aviator's wing).
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
  findInk(corners.find((c) => c[3] < 20) ?? corners[0]);
  let box = extent(0, 0, w, h);
  if (!box) return null;
  const inner = px(box.x0 + 1, box.y0 + 1);
  if (px(0, 0)[3] < 20 && inner[3] > 200) {
    findInk(inner);
    box = extent(0, 0, w, h);
    if (!box) return null;
  }
  const bands = (axis, area = box) => {
    const [from, to] = axis === 'y' ? [area.y0, area.y1] : [area.x0, area.x1];
    const has = (i) => {
      if (axis === 'y') { for (let x = area.x0; x < area.x1; x++) if (ink[i * w + x]) return true; }
      else { for (let y = area.y0; y < area.y1; y++) if (ink[y * w + i]) return true; }
      return false;
    };
    const gap = Math.max(2, Math.round((axis === 'y' ? 0.025 : 0.03) * (to - from)));
    const out = [];
    let start = null;
    for (let i = from; i <= to; i++) {
      const on = i < to && has(i);
      if (on && start === null) start = i;
      if (!on && start !== null) {
        if (out.length && start - out[out.length - 1][1] < gap) out[out.length - 1][1] = i;
        else out.push([start, i]);
        start = null;
      }
    }
    return out;
  };
  const compact = (b) => b && b.x1 - b.x0 <= 2.5 * (b.y1 - b.y0);
  let mark = null;
  const ys = bands('y');
  if (region) mark = extent(Math.round(region[0] * w), Math.round(region[1] * h), Math.round(region[2] * w), Math.round(region[3] * h));
  else if (ys.length > 1) mark = extent(box.x0, ys[0][0], box.x1, ys[0][1]);
  else {
    const xs = bands('x');
    if (xs.length > 1) {
      mark = extent(xs[0][0], box.y0, xs[0][1], box.y1);
      const name = extent(xs[1][0], box.y0, xs[xs.length - 1][1], box.y1);
      const line = name && Math.max(...bands('y', name).map(([a, b]) => b - a));
      if (mark && name && (mark.y1 - mark.y0 < 1.3 * line || name.x1 - name.x0 < mark.x1 - mark.x0)) mark = null;
    }
  }
  if (!mark || (!region && !compact(mark))) return null;
  const pad = 0.04 * Math.max(mark.x1 - mark.x0, mark.y1 - mark.y0);
  const x0 = Math.max(0, mark.x0 - pad), y0 = Math.max(0, mark.y0 - pad);
  const x1 = Math.min(w, mark.x1 + pad), y1 = Math.min(h, mark.y1 + pad);
  return { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
}

const recordFile = (id) => (id.startsWith('group:') ? `src/data/groups/${id.slice(6)}.yaml` : `src/data/brands/${id}.yaml`);
const cut = [], notFound = [], skipped = [];
for (const entry of ids) {
  const id = entry.id ?? entry;
  const yamlFile = recordFile(id);
  const yaml = readFileSync(yamlFile, 'utf8');
  const logo = yaml.match(/^logo: (.+)$/m)?.[1].trim();
  if (!logo) { skipped.push(`${id}: no logo`); continue; }
  if (/^logomark:/m.test(yaml)) { skipped.push(`${id}: already has a logomark`); continue; }
  const source = join(dirname(yamlFile), logo);
  const ext = extname(source);
  const base = id.replace(/^group:/, '');
  const target = join(logosDir, `${base}-logomark${ext === '.svg' ? '.svg' : '.png'}`);
  if (existsSync(target)) { skipped.push(`${id}: ${target} exists`); continue; }
  const box = await findMark(source, entry.box, entry.exact);
  if (!box) { notFound.push(id); continue; }
  if (!dry) {
    if (ext === '.svg') {
      const svg = readFileSync(source, 'utf8');
      const open = svg.match(/<svg\b[^>]*>/)[0];
      const vb = open.match(/viewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
      if (!vb) { notFound.push(`${id} (SVG without a viewBox)`); continue; }
      const [vx, vy, vw, vh] = vb;
      const nb = [vx + box.x * vw, vy + box.y * vh, box.w * vw, box.h * vh].map((n) => +n.toFixed(3));
      const scale = 400 / Math.max(nb[2], nb[3]);
      const tag = open
        .replace(/viewBox="[^"]+"/, `viewBox="${nb.join(' ')}"`)
        .replace(/\swidth="[^"]*"/, ` width="${+(nb[2] * scale).toFixed(1)}"`)
        .replace(/\sheight="[^"]*"/, ` height="${+(nb[3] * scale).toFixed(1)}"`);
      writeFileSync(target, svg.replace(open, tag));
    } else {
      const meta = await sharp(source).metadata();
      const left = Math.round(box.x * meta.width), top = Math.round(box.y * meta.height);
      const width = Math.min(meta.width - left, Math.round(box.w * meta.width)), height = Math.min(meta.height - top, Math.round(box.h * meta.height));
      await sharp(source).extract({ left, top, width, height }).png().toFile(target);
    }
    // The credit is the logo's: the same page, the same owner.
    const credit = yaml.match(/^logoCredit:\n((?: {2}.*\n)+)/m);
    const block = `logomark: ../logos/${target.split('/').pop()}\nlogomarkCredit:\n${credit[1]}`;
    writeFileSync(yamlFile, yaml.replace(credit[0], credit[0] + block));
  }
  cut.push(id);
}
console.log(`Cut ${cut.length}: ${cut.join(', ')}`);
if (notFound.length) console.log(`No symbol found, to cut by hand (${notFound.length}): ${notFound.join(', ')}`);
if (skipped.length) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
