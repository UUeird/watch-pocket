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

// One CSS rule per country, giving `[data-flag="<id>"]` its flag in `--flag`, stretched to whatever box it fills, so a
// wide band shows the whole flag rather than its middle (the Netherlands would show only white). Each flag is
// inlined once.
export const flagBackgrounds = (names: CountryName[]) =>
  [...new Set(names)]
    .flatMap((country) => {
      const svg = flagSvg(country);
      if (!svg) return [];
      // An SVG keeps its proportions inside any box unless told not to.
      const art = svg.trim().replace('<svg', '<svg preserveAspectRatio="none"');
      return [`[data-flag="${flagId(country)}"]{--flag:url("data:image/svg+xml,${encodeURIComponent(art)}")}`];
    })
    .join('\n');
