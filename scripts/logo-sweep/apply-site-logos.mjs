// Adds the brand-site logos approved on the review page to the brands' and groups' files.
//
//   node scripts/logo-sweep/apply-site-logos.mjs <decisions.json>
//
// <decisions.json> is an object of the page's `siteDecisions` documents by id ({ "<id>": { "logo": "<id>/<file>" } },
// groups as `group:<id>`). Each approved file is copied from scripts/out/site-logos/ to src/data/logos/<id>.<ext>
// and set as the record's `logo`, credited `© <name>` with `source` the page it was on. It never overwrites a logo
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
for (const [docId, decision] of Object.entries(decisions)) {
  if (!decision.logo) continue;
  const site = pageOf.get(docId);
  const id = docId.replace(/^group:/, '');
  const yamlFile = join('src/data', site?.collection ?? (docId.startsWith('group:') ? 'groups' : 'brands'), `${id}.yaml`);
  const from = join('scripts/out/site-logos', decision.logo);
  const ext = extname(from).toLowerCase();
  const to = join('src/data/logos', `${id}${ext}`);
  if (!site || !existsSync(from)) {
    skipped.push(`${docId}: candidate file ${from} not found`);
    continue;
  }
  let yaml = readFileSync(yamlFile, 'utf8');
  if (/^logo:/m.test(yaml)) {
    skipped.push(`${docId}: already has a logo`);
    continue;
  }
  if (existsSync(to)) {
    skipped.push(`${docId}: ${to} already exists`);
    continue;
  }
  if (ext === '.svg') {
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
  } else copyFileSync(from, to);
  const credit = `logo: ../logos/${id}${ext}\nlogoCredit:\n  source: ${site.page}\n  license: © ${site.name.includes(':') || site.name.startsWith('&') ? JSON.stringify(site.name) : site.name}\n`;
  yaml = yaml.replace(/^(name: .*\n)/, `$1${credit}`);
  writeFileSync(yamlFile, yaml);
  added.push(docId);
  if (decision.cropMark) crops.push(docId);
}
console.log(`Added ${added.length}: ${added.join(', ')}`);
if (skipped.length) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
if (crops.length) console.log(`Cut the symbol out as logomark, by hand: ${crops.join(', ')}`);
