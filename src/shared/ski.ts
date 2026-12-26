import type { Origin } from './geo';
import { skiTown } from './region';

/** The same winter survey serves the map, the rider and the workers. */
export function runsNear(origin: Origin, snow: number) {
  const slug = snow && skiTown(origin.lat, origin.lon);
  if (slug) return import('../worker/pistes').then(m => m.load(slug, origin)).catch(() => undefined);
}
