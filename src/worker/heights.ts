import type { Raw } from './facts';
import type { Ground } from './geom';
import type { Sheet } from './survey';

// Leave shared tile edges alone, even on the finer grid.
function samples(sheet: Sheet, grid: string, n: number, put: (i: number, y: number) => void) {
  const index = sheet.list(grid + '.i'), cm = sheet.list(grid + '.cm'), w = n + 1;
  for (let k = 0; k < index.length && k < cm.length; k++) {
    const i = index[k];
    if (i >= w && i < n * w && i % w && i % w !== n) put(i, cm[k] / 100);
  }
}

// A street can flatten the bank behind a house. Restore surveyed ground
// before laying roads and foundations.
export function readGround(g: Ground, sheet: Sheet) {
  if (sheet.list('ground.cells')[0] === g.n) samples(sheet, 'ground', g.n, (i, y) => { g.h[i] = y; });
}

// A hillside drive and the road below can share a triangle. Fill the bank
// on a finer grid, leaving bridge approaches and shared tile edges alone.
export function readBank(g: Ground, sheet: Sheet) {
  const n = sheet.list('bank.cells')[0], factor = n / g.n;
  if (g.fine || !Number.isInteger(factor) || factor < 2 || factor > 4) return;
  const tops = new Map<number, number>();
  samples(sheet, 'bank', n, (i, y) => tops.set(i, y));
  if (tops.size) g.refine(factor, tops);
  return g.split;
}

// Map releases can move a wall or split a roof. Match the outline in tile
// coordinates, including the holes and the bottom storey, never just a centre.
export function roofKey(o: Raw, size: number) {
  let key = Math.round(o.lo * 10);
  // A fitted profile can replace a map estimate. Invalidate it when the map
  // gains a new height or storey count, even if the walls haven't moved.
  key = Math.imul(key ^ Math.round(o.hi * 1000), 16777619) ^ o.floors;
  for (const ring of o.rings) {
    key = Math.imul(key ^ ring.length, 16777619);
    for (const v of ring) key = Math.imul(key ^ Math.round(v * 8192 / size), 16777619);
  }
  return key & 0x7fffffff;
}

// One key for every kind of roof. Pages that still ask for roof.id will
// find no rows, rather than taking a ridge for a shop or a raised part.
export function readHeights(raw: Raw[], size: number, sheet: Sheet) {
  const keys = sheet.list('roof.key'), values = sheet.list('roof.h'), bases = sheet.list('roof.base'), rises = sheet.list('roof.rise');
  if (!keys.length || [values, bases, rises].some(a => a.length !== keys.length)) return;
  const index = new Map<number, number>();
  for (let i = 0; i < keys.length; i++) index.set(keys[i], i);
  for (const o of raw) {
    if (o.hidden || o.span || o.use === 'cover' || o.book?.front?.height) continue;
    const i = index.get(roofKey(o, size));
    if (i === undefined) continue;
    const h = values[i] / 10, rise = rises[i] / 10;
    if (!(h >= o.lo + 2 && h <= 830)) continue;
    // An unclassified median only fills a gap, including a podium or wing.
    if (rises[i] === -1) {
      if (!o.hi) o.measured = h;
      continue;
    }
    if (o.lo || o.book?.front || rise < 0 || values[i] - rises[i] < 25) continue;
    // The scan stores decimetres above -500 m. Zero means the survey
    // already used the game's footing, including on a hillside.
    if (!bases[i] || rise) {
      if (!o.book) o.profile = { h, rise, base: bases[i] ? (bases[i] - 5000) / 10 : undefined };
      continue;
    }
    // A window or hanging sign on the shop bay says nothing about the
    // upper floors. Leave any surveyed facade or high sign alone.
    if (o.book?.signs.some(({ sign }) => sign.up !== undefined || !['window', 'hanging'].includes(sign.shape))) continue;
    if (!o.hi || Math.abs(o.hi - h) > 3) o.deck = { h, base: (bases[i] - 5000) / 10, floors: o.floors, recorded: !!o.hi };
  }
}
