import photos from '../data/clear-photos.json';

const clear = new Set(photos.clear);

// Whether a maker's photo is cut out, with nothing behind the watch (see scripts/find-clear-photos.mjs).
export const isClear = (src: string) => clear.has(src);
