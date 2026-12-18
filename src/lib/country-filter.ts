// The Country chip's choice: kept in the address (?country=Japan), so it survives a reload and can be linked to, and
// carried from page to page by the frames' links (src/components/Frames.astro). It narrows every list that crosses
// brands to brands from that country. Only pages with the chip act on it, so nothing is hidden without saying so.
const param = 'country';

export const countryInAddress = () => new URLSearchParams(location.search).get(param) ?? '';

export const activeCountry = () => (document.querySelector('[data-country-chip]') ? countryInAddress() : '');

export const setCountry = (country: string) => {
  const url = new URL(location.href);
  if (country) url.searchParams.set(param, country);
  else url.searchParams.delete(param);
  history.replaceState(history.state, '', url);
  document.dispatchEvent(new CustomEvent('country:changed'));
};

// Points the frames' links at the same country, so moving between levels keeps it.
export const carryCountry = () => {
  const country = countryInAddress();
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-frames] a[href^="/"]')) {
    const url = new URL(link.href);
    if (country) url.searchParams.set(param, country);
    else if (url.searchParams.has(param)) url.searchParams.delete(param);
    else continue;
    link.href = url.pathname + url.search + url.hash;
  }
};
