import type { Origin } from './geo';
import { skiTown } from './region';
import { again } from '../worker/pull';
import type { Pistes } from '../worker/pistes';

const cache = new WeakMap<Origin, Promise<Pistes | undefined>>();
/** Workers can ask again on the next square. The rider needs the runs even when standing still. */
export function runsNear(origin: Origin, snow: number, riding?: () => boolean) {
  const slug = snow && skiTown(origin.lat, origin.lon);
  if (!slug) return;
  let file = cache.get(origin);
  if (!file) {
    file = again(async () => {
      if (riding && !riding()) return;
      const m = await import('../worker/pistes');
      return m.load(slug, origin);
    }, riding ? Infinity : 3).catch(() => { cache.delete(origin); return undefined; });
    cache.set(origin, file);
  }
  return file;
}
