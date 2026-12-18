import { activeCountry } from './country-filter';

// The founding chart's bars and tooltip, and its redraw when the Country chip changes.
export function wireFoundingChart(section: HTMLElement) {
  const { byDecade, origins }: { byDecade: Record<string, [string, string][]>; origins: string[] } = JSON.parse(section.querySelector('script[type="application/json"]')!.textContent!);
  const items = [...section.querySelectorAll<HTMLElement>('li[data-decade]')];
  const note = section.querySelector<HTMLElement>('.note')!;
  const tip = section.querySelector<HTMLElement>('.tip')!;
  const frame = section.querySelector<HTMLElement>('.frame')!;
  let shown: Record<string, string[]> = {};

  const draw = () => {
    const country = activeCountry();
    const matches = (origin: string) => !country || origin === country;
    shown = Object.fromEntries(Object.entries(byDecade).map(([decade, brands]) => [decade, brands.filter(([, origin]) => matches(origin)).map(([name]) => name)]));
    const counts = Object.values(shown).map((names) => names.length);
    const max = Math.max(1, ...counts);
    for (const item of items) {
      const names = shown[item.dataset.decade!];
      item.querySelector<HTMLElement>('.bar')!.style.height = `${(names.length / max) * 100}%`;
      item.setAttribute('aria-label', `${item.dataset.decade}s: ${names.length} brand${names.length === 1 ? '' : 's'}`);
    }
    const total = counts.reduce((sum, count) => sum + count, 0);
    note.textContent = `${total} of ${origins.filter(matches).length} brands${country && ` from ${country}`} have a founding year on record.`;
  };

  for (const item of items) {
    item.addEventListener('pointerenter', () => {
      const names = shown[item.dataset.decade!] ?? [];
      const heading = document.createElement('strong');
      heading.textContent = `${item.dataset.decade}s: ${names.length} brand${names.length === 1 ? '' : 's'}`;
      const list = names.length > 8 ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more` : names.join(', ');
      tip.replaceChildren(heading, list);
      tip.hidden = false;
      const bounds = frame.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      tip.style.left = `${Math.max(4, Math.min(rect.left - bounds.left, bounds.width - tip.offsetWidth - 4))}px`;
      tip.style.top = `${Math.max(4, rect.top - bounds.top - tip.offsetHeight + 40)}px`;
    });
    item.addEventListener('pointerleave', () => (tip.hidden = true));
  }

  document.addEventListener('country:changed', draw);
  draw();
}
