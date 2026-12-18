// Builds the review page's list of logos taken from brands' own sites (credited "© <Brand>"), for a second look:
// keep each as it is, cut the logomark out of it, or mark it as only a symbol, to be moved to `logomark`.
// Writes `scripts/out/site-logo-check.json`: one entry per brand or group, with a PNG thumbnail as a data URI,
// since the page is near its file limit and can't take one file per logo.
//
//   node scripts/logo-sweep/build-site-logo-check.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import sharp from 'sharp';
import { load } from '../lib/data.mjs';

const out = 'scripts/out/site-logo-check.json';
const fromSite = (credit) => typeof credit?.license === 'string' && credit.license.startsWith('©');

const records = [...load('brands'), ...load('groups')].filter((r) => r.data.logo && fromSite(r.data.logoCredit));
const entries = [];
for (const r of records) {
  const file = join(dirname(r.file), r.data.logo);
  try {
    const png = await sharp(file, { density: 150 })
      .resize(360, 180, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    entries.push({
      docId: r.collection === 'groups' ? `group:${r.id}` : r.id,
      name: r.data.name,
      kind: r.collection === 'groups' ? 'group' : 'brand',
      source: r.data.logoCredit.source,
      file: r.data.logo.split('/').pop(),
      hasLogomark: Boolean(r.data.logomark),
      whole: `data:image/png;base64,${png.toString('base64')}`,
    });
  } catch (error) {
    console.warn(`${r.id}: ${error.message}`);
  }
}
entries.sort((a, b) => a.name.localeCompare(b.name));
mkdirSync('scripts/out', { recursive: true });
writeFileSync(out, JSON.stringify(entries));
console.log(`${entries.length} logos from brands' sites → ${out}`);
