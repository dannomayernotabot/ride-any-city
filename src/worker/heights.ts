import type { Raw } from './facts';
import type { Ground } from './geom';
import type { Sheet } from './survey';

// A street can flatten the bank behind a house. Restore surveyed ground
// before laying roads and foundations, leaving shared tile edges alone.
export function readGround(g: Ground, sheet: Sheet) {
  if (sheet.list('ground.cells')[0] !== g.n) return;
  const index = sheet.list('ground.i'), cm = sheet.list('ground.cm'), w = g.n + 1;
  for (let k = 0; k < index.length && k < cm.length; k++) {
    const i = index[k];
    if (i >= w && i < g.h.length - w && i % w && i % w !== g.n) g.h[i] = cm[k] / 100;
  }
}

// Map releases can move a wall or split a roof. Match the outline in tile
// coordinates, including the holes and the bottom storey, never just a centre.
export function roofKey(o: Raw, size: number, profile = false) {
  let key = Math.round(o.lo * 10);
  // A fitted profile can replace a map estimate. Invalidate it when the map
  // gains a new height or storey count, even if the walls haven't moved.
  if (profile) key = Math.imul(key ^ Math.round(o.hi * 1000), 16777619) ^ o.floors;
  for (const ring of o.rings) {
    key = Math.imul(key ^ ring.length, 16777619);
    for (const v of ring) key = Math.imul(key ^ Math.round(v * 8192 / size), 16777619);
  }
  return key & 0x7fffffff;
}

// A later map may correct an estimate without moving a single wall.
export function deckKey(o: Raw, size: number) {
  return (Math.imul(roofKey(o, size), 16777619) ^ (Math.round(o.hi * 10) * 256 + o.floors)) & 0x7fffffff;
}

export function readHeights(raw: Raw[], size: number, sheet: Sheet) {
  const keys = sheet.list('roof.id'), values = sheet.list('roof.h'), bases = sheet.list('roof.base'), rises = sheet.list('roof.rise'), index = new Map<number, number>();
  for (let i = 0; i < keys.length; i++) index.set(keys[i], i);
  for (const o of raw) {
    if (o.hidden || o.span || o.use === 'cover' || o.book?.front?.height) continue;
    if (rises.length ? o.lo || o.book : bases.length ? o.lo || o.book?.front : o.hi) continue;
    const i = index.get(bases.length ? deckKey(o, size) : roofKey(o, size, !!rises.length));
    if (i === undefined) continue;
    // A window or hanging sign on the shop bay says nothing about the
    // upper floors. Leave any surveyed facade or high sign alone.
    if (bases.length && o.book?.signs.some(({ sign }) => sign.up !== undefined || !['window', 'hanging'].includes(sign.shape))) continue;
    const h = values[i] / 10;
    if (!(h >= o.lo + 2 && h <= 830)) continue;
    if (rises.length) {
      if (rises[i] >= 0 && values[i] - rises[i] >= 25) o.profile = { h, rise: rises[i] / 10 };
    } else if (!bases.length) o.measured = h;
    else if (Number.isFinite(bases[i]) && (!o.hi || Math.abs(o.hi - h) > 3)) o.deck = { h, base: bases[i] / 10, floors: o.floors, recorded: !!o.hi };
  }
}
