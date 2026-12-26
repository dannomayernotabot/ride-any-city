import type { Raw } from './facts';
import type { Sheet } from './survey';

// Map releases can move a wall or split a roof. Match the outline in tile
// coordinates, including the holes and the bottom storey, never just a centre.
export function roofKey(o: Raw, size: number) {
  let key = Math.round(o.lo * 10);
  for (const ring of o.rings) {
    key = Math.imul(key ^ ring.length, 16777619);
    for (const v of ring) key = Math.imul(key ^ Math.round(v * 8192 / size), 16777619);
  }
  return key & 0x7fffffff;
}

export function readHeights(raw: Raw[], size: number, sheet: Sheet) {
  const keys = sheet.list('roof.id'), values = sheet.list('roof.h'), heights = new Map<number, number>();
  for (let i = 0; i < keys.length; i++) heights.set(keys[i], values[i] / 10);
  for (const o of raw) if (!o.hi && !o.book?.front?.height && !o.hidden && !o.span && o.use !== 'cover') {
    const h = heights.get(roofKey(o, size));
    if (h && h >= o.lo + 2 && h <= 830) o.measured = h;
  }
}
