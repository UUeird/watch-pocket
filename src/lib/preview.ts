// What a shared link to a page shows in a message or post: a name, a line about it and a photo. Without these tags,
// which src/layouts/Base.astro writes, each app picks an image off the page itself, or none.
import { getImage } from 'astro:assets';
import { formatPeriods, href, label, plural } from './catalog';
import { contentsOf, type Catalog, type Place } from './frames';
import { linePhotos, modelPhotos, movementPhotos, referencePhotos, type TilePhoto } from './tile-photos';

export interface Preview {
  title?: string;
  description?: string;
  image?: { src: string; alt: string; width?: number; height?: number };
}

// The site's own card, for a page with no photo of its own.
export const siteImage = { src: href('/social-card.png'), alt: 'WatchPocket', width: 1200, height: 630 };

const photosOf = (catalog: Catalog, place: Place): TilePhoto[] => {
  switch (place.level) {
    case 'references':
      return referencePhotos(place.model, place.reference, place.brand.data.name);
    case 'models':
      return modelPhotos(place.model, place.brand.data.name);
    case 'lines':
    case 'brands':
      return linePhotos(contentsOf(catalog, place).models, place.brand.data.name, 1);
    case 'movements':
      return movementPhotos(place.movement, place.brand.data.name);
    default:
      return [];
  }
};

// The photo that leads the page. Ours goes out as a JPEG, since some apps don't read WebP; a maker's is named where it
// is, on their site.
const imageOf = async (photo: TilePhoto | undefined): Promise<Preview['image']> => {
  if (!photo) return undefined;
  if ('src' in photo) return { src: photo.src, alt: photo.alt };
  const { src, attributes } = await getImage({ src: photo.file, width: Math.min(photo.file.width, 1200), format: 'jpg', background: '#ffffff' });
  return { src, alt: photo.alt, width: attributes.width, height: attributes.height };
};

const sentence = (parts: (string | undefined | false)[]) => {
  const text = parts.filter(Boolean).join(' · ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : undefined;
};

const wordsOf = (catalog: Catalog, place: Place): Pick<Preview, 'title' | 'description'> => {
  const { brands, lines, models, references } = contentsOf(catalog, place);
  const holds = [brands, lines, models, references].map((items, index) => items.length > 0 && plural(items.length, ['brand', 'line', 'model', 'reference'][index]));
  switch (place.level) {
    case 'references': {
      const { reference, model, brand } = place;
      const { ref, caseSize, metals, movementType, periods } = reference;
      return {
        title: `${brand.data.name} ${model.data.name} ${ref}`,
        description: sentence([model.data.style && `${label(model.data.style)} style`, caseSize !== undefined && `${caseSize} mm`, metals.map(label).join(' and '), movementType && label(movementType), formatPeriods(periods)]),
      };
    }
    case 'models':
      return { description: sentence([place.model.data.style && `${label(place.model.data.style)} style`, ...holds]) };
    case 'lines':
      return { description: place.line.data.description ?? sentence(holds) };
    case 'brands':
      return { description: sentence([place.brand.data.origin, ...holds]) };
    case 'groups':
      return { description: sentence(['Watch group', ...holds]) };
    case 'movements':
      return { description: place.movement.data.description ?? 'Watch movement' };
    case 'countries':
      return { description: `Watch brands from ${place.country}` };
  }
};

export const previewOf = async (catalog: Catalog, place?: Place): Promise<Preview> =>
  place ? { ...wordsOf(catalog, place), image: await imageOf(photosOf(catalog, place)[0]) } : {};
