// The site's navigation: every page sits inside the frames of what holds it, group › brand › line › model › reference,
// with movements branching off at brands (src/components/Frames.astro draws them). This works out, for an item and the
// view open on it, which frames surround it, which tabs it has, and where each goes.
import { activeGroups, countryHref, currentOwners, href, lineHref, movementHref, ownerHref, refHref } from './catalog';
import type { Brand, Group, Line, loadCatalog, Model, Movement, Owner, Reference } from './catalog';
import { heldBy, lifelineOf } from './timeline';

export type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
export type Entry = { reference: Reference; model: Model; line: Line; brand: Brand };

export type Level = 'groups' | 'brands' | 'lines' | 'models' | 'references' | 'movements';
// What a tab opens: a level of the items held, or another way of showing them.
export type View = Level | 'charts' | 'compare' | 'countries';

// The item a page is about. None on the site-wide lists.
export type Place =
  | { level: 'groups'; group: Group }
  | { level: 'brands'; brand: Brand }
  | { level: 'lines'; line: Line; brand: Brand }
  | { level: 'models'; model: Model; line: Line; brand: Brand }
  | ({ level: 'references' } & Entry)
  | { level: 'movements'; movement: Movement; brand: Brand }
  | { level: 'countries'; country: string };

export const viewNames: Record<View, string> = {
  groups: 'Groups',
  brands: 'Brands',
  lines: 'Lines',
  models: 'Models',
  references: 'References',
  movements: 'Movements',
  charts: 'Charts',
  compare: 'Compare',
  countries: 'Countries',
};
export const levelNames: Record<Place['level'], string> = {
  groups: 'Group',
  brands: 'Brand',
  lines: 'Line',
  models: 'Model',
  references: 'Reference',
  movements: 'Movement',
  countries: 'Country',
};

const chainDown: Level[] = ['groups', 'brands', 'lines', 'models', 'references'];
// The levels above one, top first.
const ancestorsOf = (level: Level): Level[] => (level === 'movements' ? ['groups', 'brands'] : chainDown.slice(0, chainDown.indexOf(level)));
const isLevel = (view: View): view is Level => view === 'movements' || (chainDown as View[]).includes(view);

// Everything an item holds, at every level below it. Groups only on the site-wide lists.
export interface Contents {
  groups: Group[];
  brands: Brand[];
  lines: Line[];
  models: Model[];
  references: Entry[];
  movements: Movement[];
}

// Grouped once per catalog, since every page asks.
interface Index {
  lines: Map<string, Line[]>;
  models: Map<string, Model[]>;
  references: Map<string, Entry[]>;
  movements: Map<string, Movement[]>;
  held: Map<string, Brand[]>;
  timelines: Map<string, boolean>;
}
const indexes = new WeakMap<Catalog, Index>();
const groupBy = <T>(items: T[], key: (item: T) => string) => {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const at = key(item);
    const list = map.get(at);
    if (list) list.push(item);
    else map.set(at, [item]);
  }
  return map;
};
const keyOf = ({ collection, id }: Owner) => `${collection}:${id}`;
const indexOf = (catalog: Catalog): Index => {
  let index = indexes.get(catalog);
  if (!index) {
    const held = new Map<string, Brand[]>();
    for (const brand of catalog.brands) {
      for (const owner of currentOwners(brand)) held.set(keyOf(owner), [...(held.get(keyOf(owner)) ?? []), brand]);
    }
    index = {
      lines: groupBy(catalog.brands.flatMap((brand) => catalog.linesOf(brand.id)), (line) => line.data.brand.id),
      models: groupBy(catalog.models, (model) => model.data.line.id),
      references: groupBy(catalog.references, (entry) => entry.model.id),
      movements: groupBy(catalog.movements, (movement) => movement.data.brand.id),
      held,
      timelines: new Map(),
    };
    indexes.set(catalog, index);
  }
  return index;
};

// The brands a group holds today, in whole or in part: its own, its subsidiaries', and those held through a brand.
export const brandsUnder = (catalog: Catalog, group: Group): Brand[] => {
  const { held } = indexOf(catalog);
  const found = new Set<Brand>();
  const visited = new Set<string>();
  const visit = (owner: Owner) => {
    if (visited.has(keyOf(owner))) return;
    visited.add(keyOf(owner));
    for (const brand of held.get(keyOf(owner)) ?? []) {
      found.add(brand);
      visit({ collection: 'brands', id: brand.id });
    }
    if (owner.collection === 'groups') {
      for (const other of catalog.groups) if (other.data.parent?.id === owner.id) visit({ collection: 'groups', id: other.id });
    }
  };
  visit({ collection: 'groups', id: group.id });
  return catalog.brands.filter((brand) => found.has(brand));
};

const none: Contents = { groups: [], brands: [], lines: [], models: [], references: [], movements: [] };

export const contentsOf = (catalog: Catalog, place?: Place): Contents => {
  const index = indexOf(catalog);
  const underBrands = (brands: Brand[]): Contents => {
    const lines = brands.flatMap((brand) => index.lines.get(brand.id) ?? []);
    const models = lines.flatMap((line) => index.models.get(line.id) ?? []);
    return {
      groups: [],
      brands,
      lines,
      models,
      references: models.flatMap((model) => index.references.get(model.id) ?? []),
      movements: brands.flatMap((brand) => index.movements.get(brand.id) ?? []),
    };
  };
  if (!place) return { ...underBrands(catalog.brands), groups: activeGroups(catalog.groups) };
  if (place.level === 'groups') return underBrands(brandsUnder(catalog, place.group));
  if (place.level === 'brands') return { ...underBrands([place.brand]), brands: [] };
  if (place.level === 'lines') {
    const models = index.models.get(place.line.id) ?? [];
    return { ...none, models, references: models.flatMap((model) => index.references.get(model.id) ?? []) };
  }
  if (place.level === 'models') return { ...none, references: index.references.get(place.model.id) ?? [] };
  return none;
};

// Whether an owner has a timeline to chart: it has held a brand, now or before, with years on record.
const hasTimeline = (catalog: Catalog, place: Place) => {
  if (place.level !== 'groups' && place.level !== 'brands') return false;
  const owner = { collection: place.level, id: place.level === 'groups' ? place.group.id : place.brand.id };
  const { timelines } = indexOf(catalog);
  if (!timelines.has(keyOf(owner))) timelines.set(keyOf(owner), heldBy(owner, catalog.brands).some((brand) => lifelineOf(brand, catalog.ownerName)));
  return timelines.get(keyOf(owner))!;
};

const viewsOf = (catalog: Catalog, contents: Contents, place?: Place): View[] => {
  if (!place) return ['groups', 'brands', 'lines', 'models', 'references', 'movements', 'charts'];
  const levels = (['brands', 'lines', 'models', 'references', 'movements'] as const).filter((level) => contents[level].length > 0);
  if (place.level === 'models' && contents.references.length > 1) return [...levels, 'compare'];
  return hasTimeline(catalog, place) ? [...levels, 'charts'] : levels;
};

// The view an item's own page opens on: the next level down that it has, past any level holding just one item (Apple
// opens on Apple Watch's models, not on a grid of its one line). A brand with calibres and no lines opens on those, and
// an owner holding nothing now opens on its timeline. Undefined where there's nothing to show under it, so its page
// shows the item itself.
export const defaultView = (catalog: Catalog, place: Place): View | undefined => {
  const contents = contentsOf(catalog, place);
  const views = viewsOf(catalog, contents, place);
  if (place.level !== 'brands' && place.level !== 'lines') return views[0];
  return views.find((view) => isLevel(view) && contents[view].length > 1) ?? views[0];
};

// The views of an item that have pages of their own, beyond the one its page opens on.
export const otherViews = (catalog: Catalog, place: Place) => {
  const first = defaultView(catalog, place);
  return viewsOf(catalog, contentsOf(catalog, place), place).filter((view) => view !== first);
};

const placeHref = (place: Place): string => {
  switch (place.level) {
    case 'groups':
      return href(`/ownership-groups/${place.group.id}/`);
    case 'brands':
      return href(`/brands/${place.brand.id}/`);
    case 'lines':
      return lineHref(place.line);
    case 'models':
      return href(`/brands/${place.model.id}/`);
    case 'references':
      return refHref(place.model, place.reference);
    case 'movements':
      return movementHref(place.movement);
    case 'countries':
      return countryHref(place.country);
  }
};

const rootPaths: Record<Exclude<View, 'compare'>, string> = {
  groups: '/ownership-groups/',
  brands: '/brands/',
  lines: '/lines/',
  models: '/models/',
  references: '/references/',
  movements: '/movements/',
  charts: '/chart/',
  countries: '/countries/',
};
const viewHref = (catalog: Catalog, view: View, place?: Place) => {
  if (!place) return href(rootPaths[view as Exclude<View, 'compare'>]);
  if (view === defaultView(catalog, place)) return placeHref(place);
  return view === 'compare' ? `${placeHref(place)}compare/` : `${placeHref(place)}all/${view}/`;
};

// A model's one reference, where it has just one on record. The model then has no page of its own: its tile and its old
// address lead to the reference, which says it is the only one and carries the model's facts.
export const onlyReference = (catalog: Catalog, model: Model): Reference | undefined => {
  const entries = indexOf(catalog).references.get(model.id) ?? [];
  return entries.length === 1 ? entries[0].reference : undefined;
};
export const openModel = (catalog: Catalog, model: Model) => {
  const only = onlyReference(catalog, model);
  return only ? refHref(model, only) : href(`/brands/${model.id}/`);
};

// A line's one model, where it has just one on record. The line then has no page of its own either: its tile and its old
// address lead to the model (or on to that model's one reference), which carries the line's facts.
export const onlyModel = (catalog: Catalog, line: Line): Model | undefined => {
  const models = indexOf(catalog).models.get(line.id) ?? [];
  return models.length === 1 ? models[0] : undefined;
};

// Where a brand's or line's tile goes. A level holding just one item is passed through (Apple goes straight to its one
// line, Apple Watch), so no page is a grid of a single tile. A brand with calibres or a timeline stays itself, since
// those are only reached from its own page. So does one whose whole catalog is a single reference, or its details would
// be passed by too.
export const openLine = (catalog: Catalog, line: Line) => {
  const only = onlyModel(catalog, line);
  return only ? openModel(catalog, only) : lineHref(line);
};
export const openBrand = (catalog: Catalog, brand: Brand) => {
  const place: Place = { level: 'brands', brand };
  const { lines, movements, references } = contentsOf(catalog, place);
  return lines.length === 1 && references.length !== 1 && movements.length === 0 && !hasTimeline(catalog, place) ? openLine(catalog, lines[0]) : placeHref(place);
};

export interface Head {
  level: Place['level'];
  name: string;
  // None for a line with one model or a model with one reference, which has no page to go back up to.
  href?: string;
}
export interface Tab {
  view: View;
  name: string;
  href: string;
  count?: number;
  // How many of them belong to brands from each country, for the Country chip.
  countries?: Record<string, number>;
  open: boolean;
  // How many frames it stands inside.
  depth: number;
}

// The frames around an item: the companies above its brand, where there's a single chain of them, down to itself.
const headsOf = (catalog: Catalog, place?: Place): Head[] => {
  if (!place) return [];
  if (place.level === 'countries') return [{ level: 'countries', name: place.country, href: placeHref(place) }];
  const own = (at: Place, name: string): Head => ({ level: at.level, name, href: placeHref(at) });
  const above = (owners: Owner[]): Head[] =>
    [...owners].reverse().map((owner) => ({ level: owner.collection, name: catalog.ownerName(owner)!, href: ownerHref(owner) }));
  if (place.level === 'groups') return [...above(catalog.ownersAbove({ collection: 'groups', id: place.group.id })), own(place, place.group.data.name)];
  const { brand } = place;
  const heads = [...above(catalog.ownersAbove({ collection: 'brands', id: brand.id })), own({ level: 'brands', brand }, brand.data.name)];
  if (place.level === 'movements') return [...heads, own(place, place.movement.data.name)];
  if (place.level === 'brands') return heads;
  const line = own({ level: 'lines', line: place.line, brand }, place.line.data.name);
  if (place.level === 'lines') return [...heads, line];
  heads.push(onlyModel(catalog, place.line) ? { ...line, href: undefined } : line);
  const model = own({ level: 'models', model: place.model, line: place.line, brand }, place.model.data.name);
  heads.push(onlyReference(catalog, place.model) ? { ...model, href: undefined } : model);
  return place.level === 'models' ? heads : [...heads, own(place, place.reference.ref)];
};

// The brand or group whose details stand beside the grid: the item itself, or the brand whose one line (or its one
// model) was passed through to get here. Once there was a choice of line or model, the grid takes the room.
const sidebarOf = (catalog: Catalog, place?: Place): Place | undefined => {
  if (!place || place.level === 'groups' || place.level === 'brands') return place;
  if (place.level !== 'lines' && place.level !== 'models') return undefined;
  const index = indexOf(catalog);
  const oneLine = index.lines.get(place.brand.id)?.length === 1;
  const oneModel = place.level === 'lines' || index.models.get(place.line.id)?.length === 1;
  return oneLine && oneModel ? { level: 'brands', brand: place.brand } : undefined;
};

const tally = (brands: Iterable<string | undefined>) => {
  const counts: Record<string, number> = {};
  for (const country of brands) if (country) counts[country] = (counts[country] ?? 0) + 1;
  return counts;
};

export const framesFor = (catalog: Catalog, place?: Place, open?: View) => {
  const heads = headsOf(catalog, place);
  const contents = contentsOf(catalog, place);
  const brandsById = new Map(catalog.brands.map((brand) => [brand.id, brand]));
  const originOf = (id: string) => brandsById.get(id)?.data.origin;
  // Only the lists that cross brands can be narrowed to a country.
  const acrossBrands = !place || place.level === 'groups';
  const countriesIn = (view: View): Record<string, number> | undefined => {
    if (!acrossBrands || !isLevel(view)) return undefined;
    switch (view) {
      // A group counts for each country one of its brands comes from.
      case 'groups':
        return tally(contents.groups.flatMap((group) => [...new Set([...catalog.brandsOf(group.id), ...catalog.licensesOf(group.id)].map((brand) => brand.data.origin))]));
      case 'brands':
        return tally(contents.brands.map((brand) => brand.data.origin));
      case 'references':
        return tally(contents.references.map(({ brand }) => brand.data.origin));
      case 'lines':
        return tally(contents.lines.map((line) => originOf(line.data.brand.id)));
      case 'models':
        return tally(contents.models.map((model) => originOf(model.id.split('/')[0])));
      case 'movements':
        return tally(contents.movements.map((movement) => originOf(movement.data.brand.id)));
    }
  };
  // Levels between the item and the one shown keep their frames (all of Omega's lines, holding all their models,
  // holding the references), so the nesting never skips a level. Over the whole catalog that starts at brands: most
  // brands belong to no group, so a group's frame is only drawn around what one really holds.
  const between = (view: View): Level[] =>
    isLevel(view) ? ancestorsOf(view).filter((level) => (!place ? level !== 'groups' : place.level !== 'countries' && ancestorsOf(level).includes(place.level))) : [];
  const passed = open ? between(open) : [];
  const views = open ? viewsOf(catalog, contents, place) : [];
  if (open && !views.includes(open)) views.push(open);
  const tabs: Tab[] = views.map((view) => ({
    view,
    name: viewNames[view],
    href: viewHref(catalog, view, place),
    count: isLevel(view) ? contents[view].length : undefined,
    countries: countriesIn(view),
    open: view === open,
    depth: heads.length + Math.min(between(view).length, passed.length),
  }));
  return { heads, between: passed, tabs, contents, sidebar: open ? sidebarOf(catalog, place) : undefined, acrossBrands };
};
