// Scrolling, as Tada does it (ported from tada's app/src/lib/useFadingScrollbar.ts and scroll-fades.ts):
//
// - A scrollbar that shows while you scroll and fades out when you stop. The native bar is hidden (CSS
//   `scrollbar-width: none`) and a thin thumb is drawn over the scroller's right edge instead. A native bar can't fade
//   (its pseudo-elements don't transition, and Firefox has no opacity for it) and takes a strip of gutter, which here
//   covered the brands list's Sort menu. The thumb is the scroller's sibling, not its child, so it doesn't scroll away
//   with the content and need pushing back every frame.
// - A fade at the top and the bottom of the scrolling box, shown only while there is content past that edge, so the
//   first and last rows land crisp at the ends. The box carries `scrolled-top` (content hidden above) and
//   `scrollable-bottom` (content left below), which CSS turns into the fades.
//
// The page itself scrolls the same way: `attachPageScroll` draws its thumb along the window's right edge, under the
// sticky header, and sets the classes on <body>.

// How long after the last scroll the thumb fades: past the pause between two wheel notches, so it doesn't strobe.
const IDLE_MS = 900;
// Shortest the thumb gets, in px, before it reads as a speck.
const MIN_THUMB_PX = 24;
// Gap between the thumb and the box's right edge, in px.
const INSET_PX = 3;
// A box resting at either end can report a sub-pixel offset; without slack the fade for that end would flicker on.
const SLACK = 2;

// Where the thumb sits along a track of `track` px, or null when nothing overflows.
export function thumbGeometry(scrollTop: number, scrollHeight: number, clientHeight: number, track = clientHeight) {
  const overflow = scrollHeight - clientHeight;
  if (overflow <= 1 || track <= 0) return null;
  const height = Math.min(track, Math.max(MIN_THUMB_PX, track * (clientHeight / scrollHeight)));
  // A floored thumb has less room to travel; scale by what's left, or it overhangs at full scroll.
  const travel = track - height;
  return { top: Math.min(travel, Math.max(0, travel * (scrollTop / overflow))), height };
}

// Whether there is content above and below the visible part, for the fades.
export const edges = (scrollTop: number, scrollHeight: number, clientHeight: number) => ({
  above: scrollTop > SLACK,
  below: scrollHeight - clientHeight - scrollTop > SLACK,
});

function makeThumb(host: HTMLElement, before: Node | null) {
  const thumb = document.createElement('div');
  thumb.className = 'scrollthumb';
  thumb.setAttribute('aria-hidden', 'true');
  host.insertBefore(thumb, before);
  let idle = 0;
  const flash = () => {
    thumb.classList.add('is-visible');
    clearTimeout(idle);
    idle = window.setTimeout(() => thumb.classList.remove('is-visible'), IDLE_MS);
  };
  return { thumb, flash };
}

// A box that scrolls inside the page. Its parent is the thumb's host; `fades`, if given, is the element that carries
// the fade classes (an ancestor with `position: relative`, whose ::before and ::after are the fades).
export function attachScroll(scroller: HTMLElement, fades?: HTMLElement) {
  const host = scroller.parentElement;
  if (!host) return;
  const { thumb, flash } = makeThumb(host, scroller.nextSibling);
  // Above a scroller that is lifted over the page itself, such as a menu.
  const lifted = parseInt(getComputedStyle(scroller).zIndex);
  if (!Number.isNaN(lifted)) thumb.style.zIndex = String(lifted + 1);
  let frame = 0;
  const measure = () => {
    frame = 0;
    const { scrollTop, scrollHeight, clientHeight } = scroller;
    if (fades) {
      const { above, below } = edges(scrollTop, scrollHeight, clientHeight);
      fades.classList.toggle('scrolled-top', above);
      fades.classList.toggle('scrollable-bottom', below);
    }
    const geo = scroller.offsetParent ? thumbGeometry(scrollTop, scrollHeight, clientHeight) : null;
    if (!geo) {
      thumb.style.display = 'none';
      return;
    }
    // Placed from the scroller's own offsets in their shared offsetParent; scrollTop only moves it along the track.
    const container = scroller.offsetParent as HTMLElement;
    thumb.style.display = '';
    thumb.style.top = `${scroller.offsetTop + scroller.clientTop}px`;
    thumb.style.right = `${container.clientWidth - (scroller.offsetLeft + scroller.clientLeft + scroller.clientWidth) + INSET_PX}px`;
    thumb.style.height = `${geo.height}px`;
    thumb.style.transform = `translateY(${geo.top}px)`;
  };
  const schedule = () => {
    frame ||= requestAnimationFrame(measure);
  };
  scroller.addEventListener(
    'scroll',
    () => {
      schedule();
      flash();
    },
    { passive: true },
  );
  // Content and size change without a scroll (filters, a resize): measure again, without flashing the thumb.
  const resized = new ResizeObserver(schedule);
  resized.observe(scroller);
  for (const child of scroller.children) resized.observe(child);
  new MutationObserver(schedule).observe(scroller, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  measure();
  return { refresh: schedule };
}

// The page's own scroll: the thumb runs down the window's right edge below the sticky header, and <body> carries
// the fade classes, for fades under the header and along the window's bottom.
export function attachPageScroll() {
  const page = document.scrollingElement as HTMLElement;
  const header = document.querySelector('header');
  const { thumb, flash } = makeThumb(document.body, null);
  thumb.classList.add('page');
  let frame = 0;
  const measure = () => {
    frame = 0;
    const { scrollTop, scrollHeight, clientHeight } = page;
    const { above, below } = edges(scrollTop, scrollHeight, clientHeight);
    document.body.classList.toggle('scrolled-top', above);
    document.body.classList.toggle('scrollable-bottom', below);
    const top = header?.getBoundingClientRect().bottom ?? 0;
    document.body.style.setProperty('--header-bottom', `${top}px`);
    const geo = thumbGeometry(scrollTop, scrollHeight, clientHeight, clientHeight - top - INSET_PX);
    if (!geo) {
      thumb.style.display = 'none';
      return;
    }
    thumb.style.display = '';
    thumb.style.top = `${top}px`;
    thumb.style.right = `${INSET_PX}px`;
    thumb.style.height = `${geo.height}px`;
    thumb.style.transform = `translateY(${geo.top}px)`;
  };
  const schedule = () => {
    frame ||= requestAnimationFrame(measure);
  };
  addEventListener(
    'scroll',
    () => {
      schedule();
      flash();
    },
    { passive: true },
  );
  addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(document.body);
  measure();
}
