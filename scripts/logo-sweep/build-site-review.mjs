// Builds the "Brand sites" tab's data for the logo review page from find-site-logos.mjs's output: one entry per brand
// or group, each candidate with a small PNG thumbnail inlined (the page is near its file limit, so they can't be
// files of their own), whether it is drawn mostly in white (a logo for dark headers), and the brand's flags.
//
//   node scripts/logo-sweep/build-site-review.mjs [scripts/out/site-logos.json] [scripts/out/sites.json]
//
// Candidate keys are `<id>/<file name>`, which is what a decision in the page's `siteDecisions` collection names.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import sharp from 'sharp';

const [input = 'scripts/out/site-logos.json', output = 'scripts/out/sites.json'] = process.argv.slice(2);
const { found, refused } = JSON.parse(readFileSync(input, 'utf8'));

// A thumbnail at most 320×120, kept transparent, as a data URI; null for a file sharp can't read.
async function thumb(file) {
  try {
    const png = await sharp(file, { density: 144 }).resize(320, 120, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}

// Mostly white or near-white ink with transparent surroundings: a logo made for dark backgrounds.
async function light(file) {
  try {
    const { data } = await sharp(file, { density: 72 }).resize(96, 96, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let drawn = 0;
    let pale = 0;
    let opaqueCorners = 0;
    for (let at = 0; at < data.length; at += 4) {
      if (data[at + 3] < 128) continue;
      drawn++;
      if (data[at] > 225 && data[at + 1] > 225 && data[at + 2] > 225) pale++;
    }
    if (data[3] > 200) opaqueCorners++;
    return opaqueCorners === 0 && drawn > 0 && pale / drawn > 0.75;
  } catch {
    return false;
  }
}

const sites = [];
for (const site of found) {
  const candidates = [];
  for (const c of site.candidates) {
    if (!c.file) continue;
    const image = await thumb(c.file);
    if (!image) continue;
    candidates.push({
      key: `${site.id}/${basename(c.file)}`,
      image,
      shot: c.shot ? await thumb(c.shot) : null,
      format: c.file.split('.').pop(),
      kind: c.kind,
      reason: c.reason,
      white: await light(c.file),
      src: c.src,
    });
  }
  sites.push({
    id: site.collection === 'groups' ? `group:${site.id}` : site.id,
    name: site.name,
    group: site.collection === 'groups',
    website: site.website,
    page: site.page,
    title: site.title,
    named: site.named,
    candidates,
  });
}
const refusedList = refused.map(({ id, collection, name, website, reason }) => ({ id: collection === 'groups' ? `group:${id}` : id, name, website, reason }));
writeFileSync(output, JSON.stringify({ sites, refused: refusedList }) + '\n');
const bytes = readFileSync(output).length;
console.log(`${sites.length} sites, ${sites.reduce((n, s) => n + s.candidates.length, 0)} candidates, ${refusedList.length} refused; ${(bytes / 1048576).toFixed(1)} MiB.`);
