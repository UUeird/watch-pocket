// A timeline's controls: the years shown, and the tooltip for a band. Called once for each timeline on a page,
// and for one added to a page later.
export function wireTimeline(section: HTMLElement) {
  // The years shown are remembered in this browser where storage allows.
  const buttons = [...section.querySelectorAll<HTMLButtonElement>('[data-scale-to]')];
  const setScale = (scale: string) => {
    section.dataset.scale = scale;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.scaleTo === scale));
  };
  try {
    const saved = localStorage.getItem('timeline.scale');
    if (saved && buttons.some((button) => button.dataset.scaleTo === saved)) setScale(saved);
  } catch {
    // Keeps the default.
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      setScale(button.dataset.scaleTo!);
      try {
        localStorage.setItem('timeline.scale', button.dataset.scaleTo!);
      } catch {
        // Not remembered this time.
      }
    });
  }

  // One tooltip, beside the pointer: a purchase on the owner's row, or a brand's whole story on its own.
  const tip = section.querySelector<HTMLElement>('.tip')!;
  const place = (x: number, y: number) => {
    const bounds = section.getBoundingClientRect();
    tip.style.left = `${Math.max(4, Math.min(x - bounds.left + 14, bounds.width - tip.offsetWidth - 4))}px`;
    tip.style.top = `${y - bounds.top + 16}px`;
  };
  section.addEventListener('pointermove', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tip]');
    if (!target || !(event.target as HTMLElement).closest('.track')) {
      tip.hidden = true;
      return;
    }
    if (tip.textContent !== target.dataset.tip) tip.textContent = target.dataset.tip!;
    tip.hidden = false;
    place(event.clientX, event.clientY);
  });
  section.addEventListener('pointerleave', () => (tip.hidden = true));
  section.addEventListener('focusin', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tip]');
    if (!target) return;
    tip.textContent = target.dataset.tip!;
    tip.hidden = false;
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    place(rect.right, rect.top);
  });
  section.addEventListener('focusout', () => (tip.hidden = true));
}
