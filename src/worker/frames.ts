import { mercX, mercY, TILES } from '../shared/geo';
import { PLAIN, STAND, type Surf } from './geom';
import { face } from './spans';
import { EXT } from './ways';

/**
 * Bridges on frames of steel, which the map does not know about. To add one, give both ends of the steel part (latitude, longitude, latitude, longitude), its spans in metres,
 * how far the two frames stand from the middle, how far their lower edge hangs below the lowest deck over a pier and halfway between two, and the colour.
 */
const FRAMES: { at: [number, number, number, number]; spans: number[]; half: number; deep: [number, number]; rgb: number }[] = [
  // The Ship Canal Bridge in Seattle: eight lanes on top, the express lanes inside the frame.
  { at: [47.65044, -122.32252, 47.65672, -122.32252], spans: [98, 167.5, 168, 167.5, 98], half: 12.6, deep: [15, 2.6], rgb: 0x5f6f64 },
];
/**
 * Bridges whose piers belong to a model. Such a bridge runs from south to north: its middle, how far the model reaches to the south and to the north,
 * and its piers as metres north of the middle, metres to either side and radius.
 */
const MODELS: { at: [number, number]; south: number; north: number; piers: [number, number, number][] }[] = [
  { at: [47.6469, -122.347301], south: 324, north: 324, piers: [-319, -269, -219, -171.5, -72.5, 72.5, 171.5, 219, 269, 319].map((u) => [u, 7, Math.abs(u) === 72.5 ? 3.5 : 1.7]) }, // Aurora Bridge
  { at: [47.647617, -122.349759], south: 78, north: 161, piers: [[-72.65, 6.9, 0.8], [72.65, 6.9, 0.8], [96, 6.89, 0.8], [120, 6.89, 0.8], [144, 6.89, 0.8], [160, 6.89, 0.8]] }, // Fremont Bridge
  { at: [47.659774, -122.376231], south: 184, north: 184, piers: [-166, -132, -98, -64, 64, 98, 132, 166].map((u) => [u, 6.6, 1]) }, // Ballard Bridge
];
const local = (tx: number, ty: number, k: number, lat: number, lon: number): [number, number] => [(mercX(lon) * TILES - tx) * EXT * k, (mercY(lat) * TILES - ty) * EXT * k];

/** Whether a deck lies on such a frame here, so that it needs no piers of its own. x and y in map units. */
export function framed(x: number, y: number, unit: number): boolean {
  return FRAMES.some(({ at }) => {
    const [ax, ay] = [mercX(at[1]) * TILES * EXT, mercY(at[0]) * TILES * EXT], dx = mercX(at[3]) * TILES * EXT - ax, dy = mercY(at[2]) * TILES * EXT - ay, l = Math.hypot(dx, dy), s = ((x - ax) * dx + (y - ay) * dy) / l;
    return s > -8 / unit && s < l + 8 / unit && Math.abs((x - ax) * dy - (y - ay) * dx) / l < 22 / unit;
  });
}

/** Whether a model brings the piers here. x and y in map units. */
export function modelled(x: number, y: number, unit: number): boolean {
  return MODELS.some(({ at, south, north }) => { const u = (mercY(at[0]) * TILES * EXT - y) * unit; return u > -south && u < north && Math.abs(mercX(at[1]) * TILES * EXT - x) * unit < 14; });
}

/** A bar with a square section between two points. */
function bar(s: Surf, a: number[], b: number[], r: number, rgb: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1e-6;
  // Two directions across it: one level, one upright.
  const u = [-dz / flat, 0, dx / flat], v = [(-dy * dx) / flat / l, flat / l, (-dy * dz) / flat / l];
  for (const [n, m] of [[u, v], [v, u]]) for (const e of [-1, 1]) {
    const p = (q: number[], f: number) => [q[0] + (n[0] * e + m[0] * f) * r, q[1] + (n[1] * e + m[1] * f) * r, q[2] + (n[2] * e + m[2] * f) * r], [c, d, g, h] = [p(a, -1), p(b, -1), p(b, 1), p(a, 1)];
    face(s, c[0], c[1], c[2], d[0], d[1], d[2], g[0], g[1], g[2], h[0], h[1], h[2], n[0] * e, n[1] * e, n[2] * e, 0, l, 0, 0, r * 2, r * 2, rgb, PLAIN);
  }
}

/** Draws the frames that stand in a tile. decks: heights of the lowest and the highest deck near a point. */
export function buildFrames(site: { tx: number; ty: number; k: number; size: number; near: boolean; deck: Surf; below(x: number, z: number): number; decks(x: number, z: number, reach: number): [number, number] | null }): number[] {
  const { tx, ty, k, size, near, deck: out, below, decks } = site, posts: number[] = [];
  for (const { at, spans, half, deep, rgb } of FRAMES) {
    const [ax, az] = local(tx, ty, k, at[0], at[1]), [bx, bz] = local(tx, ty, k, at[2], at[3]), l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, fit = l / spans.reduce((a, b) => a + b, 0);
    if (Math.max(ax, bx) < -60 || Math.min(ax, bx) > size + 60 || Math.max(az, bz) < -60 || Math.min(az, bz) > size + 60) continue;
    let from = 0;
    for (const [n, raw] of spans.entries()) {
      const span = raw * fit, m = Math.max(4, Math.round(span / 14 / 2) * 2), ends = [n > 0, n < spans.length - 1];
      /** Both edges of the frame at one of its joints. */
      const joint = (i: number) => {
        const t = i / m, s = from + span * t, x = ax + dx * s, z = az + dz * s, y = decks(x, z, half + 8);
        if (!y) return null;
        // It is deep where it stands on a pier and curves up between them.
        const w = ends[0] && ends[1] ? Math.abs(t * 2 - 1) : ends[0] ? 1 - t : t, low = y[0] - deep[1] - (deep[0] - deep[1]) * w * w;
        return { x, z, top: y[1] - 1.75, low, mid: y[0] - 0.9, two: y[1] - y[0] > 3 };
      };
      for (let i = 0; i <= m; i++) {
        const a = joint(i), side = (o: number, y: number, q = a!) => [q.x - dz * o, y, q.z + dx * o];
        if (!a) continue;
        const cx = a.x, cz = a.z, mine = cx >= 0 && cx < size && cz >= 0 && cz < size;
        if (!mine) continue;
        for (const e of [-1, 1]) bar(out, side(half * e, a.low), side(half * e, a.top), 0.3, rgb);
        if (near) { bar(out, side(-half, a.low), side(half, a.low), 0.3, rgb); bar(out, side(-half, a.top), side(half, a.top), 0.42, rgb); if (a.two) bar(out, side(-half, a.mid), side(half, a.mid), 0.36, rgb); if (a.mid - a.low > 5) { bar(out, side(-half, a.low), side(half, a.mid), 0.17, rgb); bar(out, side(half, a.low), side(-half, a.mid), 0.17, rgb); } }
        // The pier: two shafts of concrete with a wall between them.
        if (i === 0 || (i === m && n === spans.length - 1)) {
          const foot = below(cx, cz) - 3, top = a.low - 0.4, px = -dz, pz = dx;
          for (const e of [-1, 1]) for (const [o0, o1, w0, w1] of [[half - 2.6, half + 2.6, 2.4, 2]]) block(cx, cz, px * e, pz * e, o0, o1, w0, w1, foot, top);
          block(cx, cz, px, pz, -half + 2, half - 2, 1, 1, foot, foot + (top - foot) * 0.45); block(cx, cz, px, pz, -half + 2, half - 2, 1.2, 1.2, top - 2.6, top);
          for (const e of [-1, 1]) posts.push(cx + px * half * e, cz + pz * half * e, 3, top - foot - 3);
        }
        const b = i < m ? joint(i + 1) : null;
        if (!b) continue;
        for (const e of [-1, 1]) {
          bar(out, side(half * e, a.low), side(half * e, b.low, b), 0.46, rgb); bar(out, side(half * e, a.top), side(half * e, b.top, b), 0.46, rgb);
          bar(out, side(half * e, i < m / 2 ? a.low : a.top), side(half * e, i < m / 2 ? b.top : b.low, b), 0.27, rgb);
          if (near && a.two) bar(out, side(half * e, a.mid), side(half * e, b.mid, b), 0.3, rgb);
        }
        if (near) bar(out, side(i % 2 ? half : -half, a.low), side(i % 2 ? -half : half, b.low, b), 0.2, rgb);
      }
      from += span;
    }
  }
  // Whoever rides below a model bumps into its piers.
  for (const { at, piers } of MODELS) {
    const [x, z] = local(tx, ty, k, at[0], at[1]);
    for (const [u, side, r] of piers) for (const e of [-1, 1]) { const px = x + side * e, pz = z - u; if (px < 0 || pz < 0 || px >= size || pz >= size) continue; const y = decks(px, pz, 12); if (y) posts.push(px, pz, r, y[0] - 2 - below(px, pz)); }
  }
  return posts;

  /** A shaft of concrete from one offset to another across the bridge, narrower at its top. */
  function block(x: number, z: number, px: number, pz: number, o0: number, o1: number, w0: number, w1: number, foot: number, top: number) {
    const c = (o: number, w: number) => [x + px * o - pz * w, z + pz * o + px * w], ground = foot + 3, q = (o: number, w: number, O: number, W: number, nx: number, nz: number) => { const [ax, az] = c(o, w * w0), [bx, bz] = c(O, W * w0), [ex, ez] = c(O, W * w1), [gx, gz] = c(o, w * w1), l = Math.hypot(bx - ax, bz - az); face(out, ax, foot, az, bx, foot, bz, ex, top, ez, gx, top, gz, nx, 0, nz, o - 1e3, o + l - 1e3, foot - ground, foot - ground, top - ground, top - ground, 0xa3a298, STAND); };
    q(o0, 1, o1, 1, -pz, px); q(o0, -1, o1, -1, pz, -px); q(o0, -1, o0, 1, -px, -pz); q(o1, -1, o1, 1, px, pz);
    const [ax, az] = c(o0, w1), [bx, bz] = c(o1, w1), [ex, ez] = c(o1, -w1), [gx, gz] = c(o0, -w1); face(out, ax, top, az, bx, top, bz, ex, top, ez, gx, top, gz, 0, 1, 0, 0, o1 - o0, 0, 0, w1 * 2, w1 * 2, 0xa3a298, STAND);
  }
}
