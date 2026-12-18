// Gives brands whose site logo is drawn in white the dark version found on their own site (by find-dark-logos.mjs):
// the dark one becomes the `logo`, and the white one moves to `logoOnDark`, keeping its credit.
//
//   node scripts/logo-sweep/apply-dark-logos.mjs <picks.json>
//
// <picks.json> maps brand ids (groups as `group:<id>`) to the approved candidates in scripts/out/dark-logos/, as
// "<id>/<file>" or a list of them showing the same logo; of a list, an SVG is taken first, else the largest image.
// The white file is renamed <id>-on-dark.<ext> and the dark one copied to <id>.<ext>, credited `© <name>` with
// `source` the page it was read from. A logomark cut from the white logo moves with it, to `logomarkOnDark`; cut a
// new one from the dark logo with cut-logomarks.mjs (the ids are listed at the end). Never overwrites a file.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import sharp from 'sharp';
import { copyLogo } from './site-page.mjs';

const picks = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { found } = JSON.parse(readFileSync('scripts/out/dark-logos.json', 'utf8'));
const siteOf = new Map(found.map((site) => [`${site.collection === 'groups' ? 'group:' : ''}${site.id}`, site]));
const logosDir = 'src/data/logos';

const added = [];
const skipped = [];
const marks = [];
for (const [docId, pick] of Object.entries(picks)) {
  const site = siteOf.get(docId);
  if (!site) {
    skipped.push(`${docId}: not in the search's results`);
    continue;
  }
  const id = site.id;
  // The candidate to use: an SVG, else the one with the most pixels.
  const files = [pick].flat().map((file) => join('scripts/out/dark-logos', file));
  const sized = await Promise.all(files.map(async (file) => ({ file, svg: extname(file) === '.svg', area: await sharp(file).metadata().then(({ width, height }) => width * height, () => 0) })));
  const from = sized.sort((a, b) => b.svg - a.svg || b.area - a.area)[0].file;

  const yamlFile = join('src/data', site.collection, `${id}.yaml`);
  let yaml = readFileSync(yamlFile, 'utf8');
  if (/^logoOnDark:/m.test(yaml)) {
    skipped.push(`${docId}: already has a logoOnDark`);
    continue;
  }
  const white = /^logo: \.\.\/logos\/(.+)\n/m.exec(yaml)?.[1];
  const whiteTo = `${id}-on-dark${extname(white)}`;
  const darkTo = `${id}${extname(from).toLowerCase()}`;
  const mark = /^logomark: \.\.\/logos\/(.+)\n/m.exec(yaml)?.[1];
  const markTo = mark && `${basename(mark, extname(mark))}-on-dark${extname(mark)}`;
  const taken = [whiteTo, markTo].filter(Boolean).find((name) => existsSync(join(logosDir, name)));
  if (taken || (darkTo !== white && existsSync(join(logosDir, darkTo)))) {
    skipped.push(`${docId}: ${taken ?? darkTo} already exists`);
    continue;
  }

  renameSync(join(logosDir, white), join(logosDir, whiteTo));
  copyLogo(from, join(logosDir, darkTo));
  const name = site.name.includes(':') || site.name.startsWith('&') ? JSON.stringify(site.name) : site.name;
  // The white logo's lines become `logoOnDark`, after the new `logo`.
  yaml = yaml.replace(/^logo: .*\nlogoCredit:\n((?:  .*\n)+)/m, (_, credit) =>
    `logo: ../logos/${darkTo}\nlogoCredit:\n  source: ${site.read}\n  license: © ${name}\n` +
    `logoOnDark: ../logos/${whiteTo}\nlogoOnDarkCredit:\n${credit}`);
  if (mark) {
    renameSync(join(logosDir, mark), join(logosDir, markTo));
    yaml = yaml
      .replace(/^logomark: .*\n/m, `logomarkOnDark: ../logos/${markTo}\n`)
      .replace(/^logomarkCredit:/m, 'logomarkOnDarkCredit:');
    marks.push(docId);
  }
  writeFileSync(yamlFile, yaml);
  added.push(docId);
}
console.log(`Added ${added.length}: ${added.join(', ')}`);
if (skipped.length) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
if (marks.length) console.log(`Logomark moved to logomarkOnDark; cut a new one from the dark logo:\n${JSON.stringify(marks)}`);
