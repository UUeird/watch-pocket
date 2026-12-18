// Adds the brand-site logos approved on the review page to the brands' and groups' files.
//
//   node scripts/logo-sweep/apply-site-logos.mjs <decisions.json>
//
// <decisions.json> is an object of the page's `siteDecisions` documents by id ({ "<id>": { "logo": "<id>/<file>",
// "logomark": "<id>/<file>", "logoOnDark": "<id>/<file>" } }, groups as `group:<id>`). Each approved file is copied from scripts/out/site-logos/ to
// src/data/logos/<id>.<ext> (a logomark to <id>-logomark.<ext>, a white version to <id>-on-dark.<ext>) and set as the record's `logo` or `logomark`, credited
// `© <name>` with `source` the page it was on. It never overwrites a logo
// file or a `logo` already set, and lists the ones it skipped. An SVG without a width and height gets them from its
// viewBox, which the build needs to size it, and a DOCTYPE declaring entities has them expanded and is dropped.
// `cropMark` decisions are listed for doing by hand.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const [decisionsFile] = process.argv.slice(2);
const decisions = JSON.parse(readFileSync(decisionsFile, 'utf8'));
const { found } = JSON.parse(readFileSync('scripts/out/site-logos.json', 'utf8'));
const pageOf = new Map(found.map((site) => [`${site.collection === 'groups' ? 'group:' : ''}${site.id}`, site]));

const added = [];
const skipped = [];
const crops = [];
// Copies a candidate file to src/data/logos/<name><ext>, readying an SVG for the build.
function copyLogo(from, to) {
  if (extname(from).toLowerCase() !== '.svg') {
    copyFileSync(from, to);
    return;
  }
  let svg = readFileSync(from, 'utf8');
  // An Illustrator export's DOCTYPE declares entities the build's image reader can't follow: expand them and drop it.
  const entities = new Map([...svg.matchAll(/<!ENTITY\s+(\S+)\s+"([^"]*)"\s*>/g)].map(([, name, value]) => [name, value]));
  svg = svg.replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/, '').replace(/&([\w.-]+);/g, (whole, name) => entities.get(name) ?? whole);
  const open = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
  const viewBox = /viewBox="([^"]+)"/.exec(open)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if (viewBox?.length === 4 && !/\swidth="/.test(open) && !/\sheight="/.test(open)) {
    svg = svg.replace(open, open.replace(/^<svg\b/, `<svg width="${viewBox[2]}" height="${viewBox[3]}"`));
  }
  writeFileSync(to, svg);
}

// The roles a decision can give files: the whole logo, the symbol alone from a file of its own, and the brand's own
// version for a dark background.
const roles = [
  { key: 'logo', field: 'logo', suffix: '' },
  { key: 'logomark', field: 'logomark', suffix: '-logomark' },
  { key: 'logoOnDark', field: 'logoOnDark', suffix: '-on-dark' },
];

for (const [docId, decision] of Object.entries(decisions)) {
  if (!roles.some(({ key }) => decision[key])) continue;
  const site = pageOf.get(docId);
  const id = docId.replace(/^group:/, '');
  const yamlFile = join('src/data', site?.collection ?? (docId.startsWith('group:') ? 'groups' : 'brands'), `${id}.yaml`);
  if (!site) {
    skipped.push(`${docId}: not in the sweep's results`);
    continue;
  }
  let yaml = readFileSync(yamlFile, 'utf8');
  const name = site.name.includes(':') || site.name.startsWith('&') ? JSON.stringify(site.name) : site.name;
  const lines = [];
  for (const { key, field, suffix } of roles) {
    if (!decision[key]) continue;
    const from = join('scripts/out/site-logos', decision[key]);
    const ext = extname(from).toLowerCase();
    const to = join('src/data/logos', `${id}${suffix}${ext}`);
    if (!existsSync(from)) skipped.push(`${docId}: candidate file ${from} not found`);
    else if (new RegExp(`^${field}:`, 'm').test(yaml)) skipped.push(`${docId}: already has a ${field}`);
    else if (existsSync(to)) skipped.push(`${docId}: ${to} already exists`);
    else {
      copyLogo(from, to);
      lines.push(`${field}: ../logos/${id}${suffix}${ext}\n${field}Credit:\n  source: ${site.page}\n  license: © ${name}\n`);
    }
  }
  if (lines.length === 0) continue;
  // After `name`, or after the logo's own lines where it already has one.
  const after = /^logoCredit:\n(  .*\n)+/m.exec(yaml) ?? /^name: .*\n/m.exec(yaml);
  yaml = yaml.slice(0, after.index + after[0].length) + lines.join('') + yaml.slice(after.index + after[0].length);
  writeFileSync(yamlFile, yaml);
  added.push(docId);
  if (decision.cropMark && !decision.logomark) crops.push(docId);
}
console.log(`Added ${added.length}: ${added.join(', ')}`);
if (skipped.length) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
if (crops.length) console.log(`Cut the symbol out as logomark, by hand: ${crops.join(', ')}`);
