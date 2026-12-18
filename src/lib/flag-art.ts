// Flags as pictures, for places an emoji can't go, such as a background. Countries with an emoji flag use the
// flag-icons set (MIT, https://github.com/lipis/flag-icons), found by the emoji's two letters; one without (East
// Germany) uses its own picture under public/flags.
import { countries, type CountryName } from './countries';

const iconSet = import.meta.glob<string>('../../node_modules/flag-icons/flags/4x3/*.svg', { query: '?raw', import: 'default', eager: true });
const ownSet = import.meta.glob<string>('../../public/flags/*.svg', { query: '?raw', import: 'default', eager: true });

// The ISO code an emoji flag spells in regional-indicator letters: 🇨🇭 → `ch`.
const codeOf = (emoji: string) =>
  [...emoji].map((char) => String.fromCharCode(char.codePointAt(0)! - 0x1f1e6 + 97)).join('');

// A short id for the country's flag, for CSS: `ch`, or the picture's file name, `east-germany`.
export const flagId = (country: CountryName) => {
  const { flag, flagImage } = countries[country] as { flag?: string; flagImage?: string };
  return flag ? codeOf(flag) : flagImage?.replace(/^.*\/|\.svg$/g, '');
};

// The country's flag as SVG text.
export const flagSvg = (country: CountryName) => {
  const { flag } = countries[country] as { flag?: string };
  const id = flagId(country);
  if (!id) return undefined;
  return flag ? iconSet[`../../node_modules/flag-icons/flags/4x3/${id}.svg`] : ownSet[`../../public/flags/${id}.svg`];
};

// Flags of horizontal stripes, which a wide band would crop to the middle stripe alone (the Netherlands to white). They
// are stretched to the band instead, which keeps every stripe; others are cropped, so a circle or star keeps its shape.
const striped = new Set(['at', 'by', 'de', 'ee', 'es', 'hu', 'id', 'lt', 'lu', 'nl', 'pl', 'ru', 'th', 'ua']);

// One CSS rule per country, giving `[data-flag="<id>"]` its flag in `--flag`, as a background image, and in
// `--flag-size` how it fits. Each flag is inlined once.
export const flagBackgrounds = (names: CountryName[]) =>
  [...new Set(names)]
    .flatMap((country) => {
      const svg = flagSvg(country);
      const id = flagId(country)!;
      if (!svg) return [];
      const stretch = striped.has(id);
      // An SVG keeps its proportions inside any box unless told not to.
      const art = stretch ? svg.trim().replace('<svg', '<svg preserveAspectRatio="none"') : svg.trim();
      return [`[data-flag="${id}"]{--flag:url("data:image/svg+xml,${encodeURIComponent(art)}");--flag-size:${stretch ? '100% 100%' : 'cover'}}`];
    })
    .join('\n');
