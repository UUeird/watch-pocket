// A long list of tiles (Tiles.astro) keeps only its first tiles in the page, and adds the rest a batch at a time as they
// are scrolled near: with thousands in the page, the browser checks every one each time it draws, which slows down even
// pointing at a tile. The rest wait as data beside the list, and the filters over it search and count them all the same.
import { carryCountry } from './country-filter';

// How many tiles a long list starts with, and adds at a time.
export const batch = 200;

// A tile still to be built, as Tiles.astro writes it into the page.
export interface TileData {
  href: string;
  title: string;
  detail?: string;
  badge?: string;
  // The attributes of its photo's <img>.
  photo?: Record<string, string>;
  // Its `data-` attributes, without the prefix, which the filters match.
  data: Record<string, string>;
}

// What the filters need of an item: a tile or row in the page, or one of these still to be built.
export interface Row {
  dataset: Record<string, string | undefined>;
  hidden: HTMLElement['hidden'];
}

interface TileRow extends Row {
  // The tile's element, once there is one.
  tile?: HTMLElement;
  waiting?: TileData;
}

function build(template: HTMLTemplateElement, { href, title, detail, badge, photo, data }: TileData) {
  const tile = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  Object.assign(tile.dataset, data);
  tile.querySelector('a')!.setAttribute('href', href);
  const fill = (selector: string, text?: string) => {
    const part = tile.querySelector(selector)!;
    if (text) part.textContent = text;
    else part.remove();
  };
  fill('strong', title);
  fill('.detail', detail);
  fill('.badge', badge);
  if (photo) {
    const img = document.createElement('img');
    // `loading` goes first, or the photo would start loading as soon as it has a source.
    img.loading = 'lazy';
    img.addEventListener('error', () => img.remove());
    for (const [name, value] of Object.entries(photo)) img.setAttribute(name, value);
    tile.querySelector('.blank')!.before(img);
  }
  return tile;
}

function start(list: HTMLElement) {
  const template = list.parentElement!.querySelector<HTMLTemplateElement>('template[data-tile]')!;
  const waiting: TileData[] = JSON.parse(list.parentElement!.querySelector('script[data-tiles]')!.textContent!);
  const rows: TileRow[] = [
    ...[...list.children].map((tile) => ({ dataset: (tile as HTMLElement).dataset, hidden: false, tile: tile as HTMLElement })),
    ...waiting.map((data) => ({ dataset: data.data, hidden: false, waiting: data })),
  ];
  // The rows the filters leave, and how many of them are in the page.
  let showing = rows;
  let drawn = list.children.length;

  // Marks the end of the tiles in the page: more are added when it comes within a few rows of view.
  const end = document.createElement('div');
  list.after(end);
  const near = new IntersectionObserver(([entry]) => entry.isIntersecting && add(), { root: list.closest('[data-scroller]'), rootMargin: '0px 0px 1500px 0px' });
  // Watching afresh reports where the end is now, so a batch too short to push it out of reach is followed by another.
  const watch = () => {
    near.disconnect();
    if (drawn < showing.length) near.observe(end);
  };
  const add = () => {
    const next = showing.slice(drawn, drawn + batch);
    drawn += next.length;
    list.append(...next.map((row) => (row.tile ??= build(template, row.waiting!))));
    carryCountry();
    watch();
  };
  watch();

  return {
    rows: rows as Row[],
    // Starts the list again from the rows not hidden.
    draw() {
      const left = rows.filter((row) => !row.hidden);
      if (left.length === showing.length && left.every((row, index) => row === showing[index])) return;
      showing = left;
      drawn = 0;
      list.replaceChildren();
      add();
    },
  };
}

const started = new WeakMap<HTMLElement, ReturnType<typeof start>>();

// The long list drawn in an element, or undefined where all its items are in the page.
export function longList(list: HTMLElement | null) {
  if (!list?.matches('[data-long]')) return undefined;
  if (!started.has(list)) started.set(list, start(list));
  return started.get(list)!;
}
