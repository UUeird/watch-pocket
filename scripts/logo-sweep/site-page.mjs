// Helpers shared by the scripts that read logos off brands' own sites.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';

// Runs in the page: an inline SVG as drawn, standalone. Colors from CSS are written in as attributes, <use> of a
// symbol is replaced by the symbol's content, and the size it is drawn at is kept where it has no viewBox.
export async function serializeSvg(tag) {
  const svg = document.querySelector(`[data-site-logo="${tag}"]`);
  const copy = svg.cloneNode(true);
  const originals = [svg, ...svg.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  originals.forEach((el, i) => {
    const style = getComputedStyle(el);
    const target = copies[i];
    for (const prop of ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule']) {
      const value = style.getPropertyValue(prop);
      if (value && !target.getAttribute(prop)) target.setAttribute(prop, value);
    }
    if (style.display === 'none') target.setAttribute('display', 'none');
    target.removeAttribute('class');
    target.removeAttribute('style');
  });
  for (const use of copy.querySelectorAll('use')) {
    const ref = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
    const [file, id] = ref.split('#');
    let symbol = null;
    if (!file) symbol = document.getElementById(id);
    else {
      try {
        const text = await (await fetch(new URL(file, location.href))).text();
        symbol = new DOMParser().parseFromString(text, 'image/svg+xml').getElementById(id);
      } catch {}
    }
    if (!symbol) continue;
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    for (const child of symbol.childNodes) group.appendChild(child.cloneNode(true));
    if (!copy.getAttribute('viewBox') && symbol.getAttribute('viewBox')) copy.setAttribute('viewBox', symbol.getAttribute('viewBox'));
    use.replaceWith(group);
  }
  const box = svg.getBoundingClientRect();
  if (!copy.getAttribute('viewBox')) copy.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  // One the page hides (a header's other version) has no drawn size: its viewBox gives it one.
  const viewBox = copy.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
  const [width, height] = box.width > 0 ? [box.width * 4, box.height * 4] : [viewBox[2], viewBox[3]];
  copy.setAttribute('width', String(Math.round(width)));
  copy.setAttribute('height', String(Math.round(height)));
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.removeAttribute('data-site-logo');
  for (const el of copy.querySelectorAll('[data-site-logo]')) el.removeAttribute('data-site-logo');
  return new XMLSerializer().serializeToString(copy);
}

export const extensionOf = (type, url) => {
  if (/svg/.test(type)) return 'svg';
  if (/png/.test(type)) return 'png';
  if (/webp/.test(type)) return 'webp';
  if (/jpe?g/.test(type)) return 'jpg';
  if (/gif/.test(type)) return 'gif';
  const match = /\.(svg|png|webp|jpe?g|gif)(\?|$)/i.exec(url);
  return match ? match[1].toLowerCase().replace('jpeg', 'jpg') : null;
};

// Copies a candidate file to src/data/logos/<name><ext>, readying an SVG for the build.
export function copyLogo(from, to) {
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
