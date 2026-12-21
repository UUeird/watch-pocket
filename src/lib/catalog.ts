import { getCollection, type CollectionEntry } from 'astro:content';
import { refSlug } from './slug';
import { checkBrandFacts, checkModelsAgreeWithBrands, checkMovements } from './consistency';

export { refSlug };

export type Brand = CollectionEntry<'brands'>;
export type Group = CollectionEntry<'groups'>;
export type Line = CollectionEntry<'lines'>;
export type Model = CollectionEntry<'models'>;
export type Movement = CollectionEntry<'movements'>;

// A site path such as `/brands/rolex/`, prefixed with the base the site is served under.
export const href = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;

export const countrySlug = (country: string) => country.toLowerCase().replace(/[^a-z]+/g, '-');

export const countryHref = (country: string) => href(`/countries/${countrySlug(country)}/`);

export const label = (value: string) => value.replace(/-/g, ' ');

// Who controls a group, in words. A group with a parent is that parent's subsidiary.
export const controlNames = { public: 'Publicly traded', family: 'Family-owned', private: 'Privately held', foundation: 'Foundation-owned' };
export type Control = keyof typeof controlNames;
export const describeControl = ({ data: { control, parent, dissolved } }: Group) =>
  dissolved !== undefined ? `Dissolved in ${dissolved}` : parent || !control ? 'Subsidiary' : controlNames[control];

// Groups that still exist, for lists of current owners.
export const activeGroups = (groups: Group[]) => groups.filter((group) => group.data.dissolved === undefined);

// A count with its noun, e.g. `1 brand` or `3 brands`.
export const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

// The site a source link points to, used as its link text where the full URL would not fit.
export const sourceHost = (source: string) => new URL(source).hostname.replace(/^www\./, '');

type Ownership = Brand['data']['ownership'][number];
// A group or another brand.
export type Owner = Ownership['owner'];

// Usually one, but part-owners holding stakes at the same time are all current.
export const currentOwners = (brand: Brand) =>
  brand.data.ownership.filter((record) => record.to === undefined).map((record) => record.owner);

export const ownerHref = ({ collection, id }: Owner) =>
  href(collection === 'brands' ? `/brands/${id}/` : `/ownership-groups/${id}/`);

// Blank for an owner of the whole brand, which is the usual case.
export const formatStake = (stake: Ownership['stake']) =>
  stake === undefined ? '' : stake === 'unknown' ? 'Unknown' : `${stake}%`;

type Period = { from: number; to?: number };

export const formatPeriods = (periods: Period[]) =>
  periods.map(({ from, to }) => `${from}–${to ?? 'present'}`).join(', ');

// The years something was held, where either end may be unknown: `1927–present`, `?–2010`.
export const formatHeld = ({ from, to }: { from?: number; to?: number }) => `${from ?? '?'}–${to ?? 'present'}`;

// Line ids are `<brand>/<line>`, which is also the path under /brands/.
export const lineHref = (line: Line) => href(`/brands/${line.id}/`);

// Up to two initials, standing in for a brand with no logo file, e.g. `Harry Winston` → `HW`.
export const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .map((word) => word.match(/\p{L}/u)?.[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const brandStatus = ({ data }: Brand) => {
  if (data.periods.length === 0) return data.status ?? 'active';
  if (data.periods.at(-1)!.to !== undefined) return 'defunct';
  return data.periods.length > 1 ? 'revived' : 'active';
};

// The years a brand traded, up to the present while it still does. Without recorded years, its status unless that is plain active.
export const brandYears = (brand: Brand) => {
  const status = brandStatus(brand);
  return formatPeriods(brand.data.periods) || (status === 'active' ? '' : status[0].toUpperCase() + status.slice(1));
};

export type Reference = Model['data']['references'][number];

export const refHref = (model: Model, reference: Reference) => href(`/brands/${model.id}/${refSlug(reference.ref)}/`);

// Movement ids are `<maker>/<calibre>`, which is also the path under /movements/.
export const movementHref = ({ id }: { id: string }) => href(`/movements/${id}/`);

// A watch's or movement's complications in words. Nothing when it has none, so it shows no line for them, nor when they
// are not recorded.
export const describeComplications = (complications: Reference['complications']) =>
  complications?.length ? complications.map((entry) => (entry === 'gmt' ? 'GMT' : label(entry))).join(', ') : undefined;

export const describeBezel = (bezel: Reference['bezel']) =>
  bezel ? [bezel.colors.join(' and '), bezel.material, bezel.style].filter(Boolean).map((part) => label(part!)).join(', ') : '';
export const describeDial = (dial: Reference['dials'][number]) => dial.name ?? dial.color;
export const describeModelNumber = ({ number, connectivity, regions }: Reference['modelNumbers'][number]) => {
  const detail = [connectivity === 'gps' ? 'GPS' : connectivity && 'GPS + Cellular', regions].filter(Boolean).join(', ');
  return detail ? `${number} (${detail})` : number;
};
// How a reference's `gender` reads: "Men's", "Women's" or "Unisex".
export const genderLabel = (gender: 'men' | 'women' | 'unisex') => ({ men: "Men's", women: "Women's", unisex: 'Unisex' })[gender];
// The gender filter values a reference matches: a unisex reference shows under men's and women's as well.
export const genderMatches = (gender: 'men' | 'women' | 'unisex' | undefined) =>
  gender === 'unisex' ? ['unisex', 'men', 'women'] : gender ? [gender] : [];
// A reference's kind of movement in words: Automatic or Hand-wound where the winding is recorded, otherwise
// Mechanical or Quartz.
const movementKind = ({ movementType, winding }: Pick<Reference, 'movementType' | 'winding'>) =>
  winding === 'automatic' ? 'Automatic' : winding === 'manual' ? 'Hand-wound' : movementType === 'mechanical' ? 'Mechanical' : movementType === 'quartz' ? 'Quartz' : undefined;
// The movement as shown: its kind, then the calibre where one is recorded ("Automatic · 3235", or "Quartz").
export const describeMovement = (reference: Pick<Reference, 'movementType' | 'winding' | 'movement'>) =>
  [movementKind(reference), reference.movement].filter(Boolean).join(' · ');
// The kind of movement every reference of a model shares, if they all have the same one.
export const sharedMovementType = (references: Reference[]) => {
  const types = new Set(references.map(movementKind));
  const [only] = types;
  return types.size === 1 ? only : undefined;
};
export const describeBracelet = (bracelet: Reference['bracelets'][number]) => bracelet.name ?? label(bracelet.type);

// A photo's `view` as shown in a caption: "Three-quarter left", "Caseback".
type View = Reference['photos'][number]['view'];
export const viewLabel = (view: View) => view.charAt(0).toUpperCase() + view.slice(1).replaceAll('-', ' ');
// Close-ups of one part of a watch, which follow its whole-watch photos and never lead a tile.
export const isCloseUp = (view: View | undefined) => view !== undefined && !['front', 'three-quarter-left', 'three-quarter-right', 'side'].includes(view);
// Photos with whole-watch views first, keeping their order otherwise.
export const wholeFirst = <T extends { view?: View }>(photos: T[]) => [...photos].sort((a, b) => Number(isCloseUp(a.view)) - Number(isCloseUp(b.view)));

// What collectors call a reference, quoted: “Pepsi”, “Batman”. Empty when it has no nickname on record.
export const describeNicknames = (reference: Pick<Reference, 'nicknames'>) =>
  reference.nicknames.map((nickname) => `“${nickname}”`).join(', ');

// What tells a reference apart from the model's others (`siblings`, itself included): its own `name`, or else its dial,
// metals, case size and bracelet, each only where the references that record it differ in it. Undefined when nothing does.
// `withSize: false` leaves the case size out, where it is shown on its own (the badge on a reference's tile).
export const referenceName = (reference: Reference, siblings: Reference[], { withSize = true } = {}) => {
  if (reference.name) return reference.name;
  const parts = [
    (r: Reference) => (r.dials.length ? `${r.dials.map(describeDial).join(', ')} dial` : ''),
    (r: Reference) => r.metals.map(label).join(' and '),
    (r: Reference) => (withSize && r.caseSize ? `${r.caseSize} mm` : ''),
    (r: Reference) => r.bracelets.map(describeBracelet).join(' or '),
  ];
  const text = parts
    .filter((part) => new Set(siblings.map(part).filter(Boolean)).size > 1)
    .map((part) => part(reference))
    .filter(Boolean)
    .join(', ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : undefined;
};

// Every page asks for the catalog, so a build makes it once rather than once per page.
// The dev server builds it once per page request instead, so edits to data show up on reload and a failed load is not
// remembered. Every caller passes Astro.request, so a page and every component it draws (one per row, say) share one
// catalog; leaving it out is a type error. getStaticPaths has no request and passes null for a catalog of its own.
let catalog: ReturnType<typeof buildCatalog> | undefined;
const perRequest = new WeakMap<Request, ReturnType<typeof buildCatalog>>();
export const loadCatalog = (request: Request | null) => {
  if (!import.meta.env.DEV) return (catalog ??= buildCatalog());
  if (!request) return buildCatalog();
  let shared = perRequest.get(request);
  if (!shared) {
    shared = buildCatalog();
    perRequest.set(request, shared);
  }
  return shared;
};

async function buildCatalog() {
  const byName = (a: Brand | Group | Model, b: Brand | Group | Model) => a.data.name.localeCompare(b.data.name);
  const brands = (await getCollection('brands')).sort(byName);
  const groups = (await getCollection('groups')).sort(byName);
  const groupsById = new Map(groups.map((group) => [group.id, group]));
  const brandsById = new Map(brands.map((brand) => [brand.id, brand]));
  const ownerName = ({ collection, id }: Owner) => (collection === 'brands' ? brandsById : groupsById).get(id)?.data.name;
  const owns = (owner: Owner, other: Owner) => owner.collection === other.collection && owner.id === other.id;
  // Every ownership record naming this owner, current ones first.
  const holdingsOf = (owner: Owner) =>
    brands
      .flatMap((brand) => brand.data.ownership.filter((record) => owns(record.owner, owner)).map((record) => ({ brand, ...record })))
      .sort((a, b) => Number(a.to !== undefined) - Number(b.to !== undefined));
  // Who controls a brand: its own `control` when nothing owns it, or its owner's, through any parent groups and
  // owning brands. `via` names the company at the top of that chain. Unknown for a brand with several current owners.
  const groupControl = (group: Group): { control: Control; via?: string } | undefined =>
    group.data.parent ? groupControl(groupsById.get(group.data.parent.id)!) : group.data.control && { control: group.data.control, via: group.data.name };
  const brandControl = (brand: Brand): { control: Control; via?: string } | undefined => {
    const owners = currentOwners(brand);
    if (owners.length === 0) return brand.data.control ? { control: brand.data.control } : undefined;
    if (owners.length > 1) return undefined;
    const [owner] = owners;
    if (owner.collection === 'groups') return groupControl(groupsById.get(owner.id)!);
    const parent = brandsById.get(owner.id)!;
    const above = brandControl(parent);
    return above && { control: above.control, via: above.via ?? parent.data.name };
  };
  // The companies above an owner: a brand's sole current owner, a group's parent, and so on to the top.
  // Stops at a brand with no owner or several part-owners, where there is no single company above it.
  const ownersAbove = (owner: Owner): Owner[] => {
    let next: Owner | undefined;
    if (owner.collection === 'groups') {
      const parent = groupsById.get(owner.id)?.data.parent;
      next = parent && { collection: 'groups', id: parent.id };
    } else {
      const owners = currentOwners(brandsById.get(owner.id)!);
      next = owners.length === 1 ? owners[0] : undefined;
    }
    return next ? [next, ...ownersAbove(next)] : [];
  };
  const brandsOf = (groupId: string) =>
    brands.filter((brand) => currentOwners(brand).some((owner) => owns(owner, { collection: 'groups', id: groupId })));
  // Brands a group currently makes and sells under license, without owning them.
  const licensesOf = (groupId: string) =>
    brands.filter((brand) => brand.data.licensees.some((record) => record.licensee.id === groupId && record.to === undefined));
  for (const brand of brands) {
    for (const { owner } of brand.data.ownership) {
      if (ownerName(owner) === undefined) {
        throw new Error(`Brand "${brand.id}" names an owner that does not exist: "${owner.id}" in ${owner.collection}.`);
      }
      if (owns(owner, { collection: 'brands', id: brand.id })) {
        throw new Error(`Brand "${brand.id}" is listed as its own owner.`);
      }
    }
  }
  const lines = await getCollection('lines');
  const discontinued = (line: Line) => line.data.periods.at(-1)?.to !== undefined;
  // Current lines first, then oldest first, then by name, with numbers in number order (RM 07 before RM 032).
  const linesOf = (brandId: string) =>
    lines
      .filter((line) => line.data.brand.id === brandId)
      .sort(
        (a, b) =>
          Number(discontinued(a)) - Number(discontinued(b)) ||
          (a.data.periods[0]?.from ?? 0) - (b.data.periods[0]?.from ?? 0) ||
          a.data.name.localeCompare(b.data.name, 'en', { numeric: true }),
      );
  const models = (await getCollection('models')).sort(byName);
  const modelsOf = (lineId: string) => models.filter((model) => model.data.line.id === lineId);
  const collaborationsOf = (brandId: string) =>
    models.filter((model) => model.data.collaborators.some((collaborator) => collaborator.id === brandId));
  // The folder a file sits in sets its URL, so it has to agree with the parent the file names.
  for (const line of lines) {
    if (!line.id.startsWith(`${line.data.brand.id}/`)) {
      throw new Error(`Line "${line.id}" names brand "${line.data.brand.id}" but is filed under another brand's folder.`);
    }
  }
  for (const model of models) {
    if (!model.id.startsWith(`${model.data.line.id}/`)) {
      throw new Error(`Model "${model.id}" names line "${model.data.line.id}" but is filed under another line's folder.`);
    }
  }
  checkBrandFacts(brands, lines);
  checkModelsAgreeWithBrands(models, lines, brands);
  // Calibres in number order within each maker (6380 before 6497).
  const movements = (await getCollection('movements')).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  checkMovements(movements, models, brands);
  const movementsById = new Map(movements.map((movement) => [movement.id, movement]));
  const movementsOf = (brandId: string) => movements.filter((movement) => movement.data.brand.id === brandId);
  const references = models.flatMap((model) => {
    const line = lines.find((candidate) => candidate.id === model.data.line.id)!;
    const brand = brands.find((candidate) => candidate.id === line.data.brand.id)!;
    return model.data.references.map((reference) => ({ reference, model, line, brand }));
  });
  // The references that use a calibre, and the calibres that are versions of it.
  const usersOf = (movementId: string) => references.filter(({ reference }) => reference.calibre?.id === movementId);
  const versionsOf = (movementId: string) => movements.filter((movement) => movement.data.basedOn?.id === movementId);
  return {
    brands, groups, groupsById, ownerName, ownersAbove, brandControl, holdingsOf, brandsOf, licensesOf, lines, linesOf, models, modelsOf, collaborationsOf,
    references, movements, movementsById, movementsOf, usersOf, versionsOf,
  };
}
