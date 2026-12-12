import type { ImageMetadata } from 'astro';
import officialPhotos from '../data/official-photos.json';
import { sourceHost, type Model, type Movement, type Reference } from './catalog';

type Credit = Model['data']['photos'][number]['credit'];

// A photo a tile can show: one of our own copies, credited as its license asks, or the maker's image loaded from
// their site and credited to them. `general` marks a photo of the model standing in for a reference with none of
// its own.
export type TilePhoto = ({ file: ImageMetadata; credit: Credit } | { src: string; page: string }) & { alt: string; general?: boolean };

const official = officialPhotos as Record<string, { src: string; page: string }>;

// Newest first: references still on sale, then by the year they came out. Those with no years go last.
const latest = (reference: Reference) => (reference.periods.at(-1)?.to === undefined && reference.periods.length > 0 ? Infinity : (reference.periods[0]?.from ?? -Infinity));
const newestFirst = (references: Reference[]) => [...references].sort((a, b) => latest(b) - latest(a) || (b.periods[0]?.from ?? 0) - (a.periods[0]?.from ?? 0));

// The maker's images of a model's references, newest reference first.
const officialOfReferences = (model: Model, name: string) =>
  newestFirst(model.data.references).flatMap(({ ref, officialPhoto }) => (officialPhoto ? [{ ...officialPhoto, alt: `${name} ${ref}` }] : []));

// A model's photos, best first: the maker's product shots of its references, newest reference first, so its tile looks
// like those around it; then our own of its references and of the model; failing all those, the maker's image of the
// model.
export function modelPhotos(model: Model, brandName: string): TilePhoto[] {
  const name = `${brandName} ${model.data.name}`;
  const ofReferences = newestFirst(model.data.references).flatMap(({ ref, photos }) => photos.map(({ file, credit }) => ({ file, credit, alt: `${name} ${ref}` })));
  const own = model.data.photos.map(({ file, credit }) => ({ file, credit, alt: name }));
  const found = [...officialOfReferences(model, name), ...ofReferences, ...own];
  if (found.length > 0) return found;
  const shared = official[model.id];
  return shared ? [{ ...shared, alt: name }] : [];
}

// A reference's photos: the maker's product shot of it first, so it matches the references around it, then its own;
// failing those, its model's.
export function referencePhotos(model: Model, reference: Reference, brandName: string): TilePhoto[] {
  const name = `${brandName} ${model.data.name} ${reference.ref}`;
  const makers = reference.officialPhoto ? [{ ...reference.officialPhoto, alt: name }] : [];
  const own = reference.photos.map(({ file, credit }) => ({ file, credit, alt: name }));
  if (makers.length + own.length > 0) return [...makers, ...own];
  // Only photos of the model as a whole stand in, never another reference's, which may look quite different.
  const general = model.data.photos.map(({ file, credit }) => ({ file, credit, alt: name, general: true }));
  if (general.length > 0) return general;
  const shared = official[model.id];
  return shared ? [{ ...shared, alt: name, general: true }] : [];
}

// A line's photos, so cycling through them shows its range: one per reference, newest first, taking each model's in
// turn: the maker's product shots of its references first, then ours of them and of the model as a whole; for a model
// with none of those, the maker's image of the model. A line of one model still steps
// through that model's references.
export function linePhotos(models: Model[], brandName: string, limit = 5): TilePhoto[] {
  const perModel = models.map((model) => {
    const name = `${brandName} ${model.data.name}`;
    const ofReferences = newestFirst(model.data.references).flatMap(({ ref, photos }) =>
      photos.slice(0, 1).map(({ file, credit }) => ({ file, credit, alt: `${name} ${ref}` })),
    );
    const own = model.data.photos.slice(0, 1).map(({ file, credit }) => ({ file, credit, alt: name }));
    const found = [...officialOfReferences(model, name), ...ofReferences, ...own];
    if (found.length > 0) return found;
    const shared = official[model.id];
    return shared ? [{ ...shared, alt: name }] : [];
  });
  const photos: TilePhoto[] = [];
  for (let round = 0; photos.length < limit && perModel.some((list) => list.length > round); round++) {
    for (const list of perModel) if (list[round] && photos.length < limit) photos.push(list[round]);
  }
  return photos;
}

// How a photo is credited under a grid, e.g. "Photo by Matt C · CC BY 2.0", with links to the license and source.
export const creditOf = (photo: TilePhoto, brandName: string) =>
  'file' in photo
    ? { by: photo.credit.author, license: photo.credit.license, licenseUrl: photo.credit.licenseUrl, source: photo.credit.source }
    : { by: undefined, license: `© ${brandName}`, licenseUrl: undefined, source: photo.page, host: sourceHost(photo.page) };

// A movement's own photos. A movement with none shows the plain watch rather than a watch that uses it, which
// would show a dial, not the movement.
export const movementPhotos = (movement: Movement, makerName: string): TilePhoto[] =>
  movement.data.photos.map(({ file, credit }) => ({ file, credit, alt: `${makerName} ${movement.data.name} movement` }));
