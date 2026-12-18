import type { Brand } from './catalog';

export type Segment = NonNullable<Brand['data']['segment']>;

// An emoji for each segment, until it has its own art: bronze and silver medals, a gem, a crown, and a shuffle for a
// range spanning the tiers. The brand page's badge and the brands grid's tiles both use it.
export const segmentEmoji: Record<Segment, string> = { budget: '🥉', 'mid-range': '🥈', luxury: '💎', haute: '👑', broad: '🔀' };
