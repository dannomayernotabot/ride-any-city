import type { Road } from '../shared/types';

// What the town has to know of the freeways before their stream is there: it is fetched once one rides, see Life.freeways.

/** Whether the stream of flow.ts has a road to itself. Highways with crossings and lights belong to the traffic in town. */
export const flows = (r: Road) => !!r.lanes && (r.rank === 7 || r.lanes.mph >= 45);
/** What the freeway sounds like at the ears: how loud on the left and on the right, and who is passing right now. Written by stream.ts, read by audio.ts. */
export const rush = { left: 0, right: 0, passes: [] as { side: number; away: number; v: number; big: boolean }[] };
