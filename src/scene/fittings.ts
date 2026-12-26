import { hash } from '../shared/geo';
import { FIT, FLOWER_ROWS } from '../shared/types';

// The small things that end up on every wall over the years: rain pipes, vents, meters, lamps, cables, boxes of flowers.
// A square has thousands of walls to a street, and nobody sees such things from afar. So the worker only notes the walls, and the boxes are made here, for those around the rider.

type V = [number, number, number];
const PIPES = [0x3b3f41, 0x6f7270, 0x4a3a30, 0x8b8a84], METAL = 0x9a9c9a, DARK = 0x1d1f21, WARM = 0xf3d6a0;

/** Hangs everything on wall number i of a square, as boxes in the nine numbers of worker/trim.ts. (ox, oz): the corner of the square, seen from where the boxes are measured. */
export function fit(out: number[], walls: Float32Array, i: number, ox: number, oz: number, scale = 1) {
  const [ax, az, bx, bz, ga, gb, ref, top, floors, bays, door, kind, seed] = walls.subarray(i * FIT, i * FIT + FIT), len = Math.hypot(bx - ax, bz - az), shop = kind % 2 === 1, lobby = kind === 4, home = kind > 1 && !lobby;
  if (len < 2.6 || top - ref < 2.5) return;
  const tx = (bx - ax) / len, tz = (bz - az) / len, id = Math.floor(seed * 1e6), pick = (k: number) => hash(id, k + Math.round(ax * 3 + az * 7)), bay = len / bays, fh = (top - ref) / floors;
  /** The ground at t metres along the wall, and a point o metres out of it. */
  const soil = (t: number) => ga + ((gb - ga) * t) / len, up = (t: number, o: number, y: number): V => [ox + (ax + tx * t + tz * o) * scale, y, oz + (az + tz * t - tx * o) * scale];
  /** A box around t: from t0 to t1 along the wall, y0 to y1 up, o0 to o1 out of it. */
  const box = (t: number, t0: number, t1: number, y0: number, y1: number, o0: number, o1: number, rgb: number) => { const o = (o0 + o1) / 2, y = (y0 + y1) / 2; out.push(...up(t + t0, o, y), ...up(t + t1, o, y), (o1 - o0) / 2, (y1 - y0) / 2, rgb); };
  const bar = (a: V, b: V, r: number, rgb: number) => { out.push(...a, ...b, r, r, rgb); }, pipe = (t: number, y0: number, y1: number, r: number, rgb: number, o = 0.05) => bar(up(t, o, y0), up(t, o, y1), r, rgb);

  // Rain comes down in a pipe near one end, on long walls near both, and never in front of a shop window.
  const rain = PIPES[Math.floor(pick(1) * PIPES.length)];
  if (top - ref < 30) for (const t of len > 16 ? [0.16, len - 0.16] : [pick(2) < 0.5 ? 0.16 : len - 0.16]) {
    if (pick(3 + t) > (home ? 0.85 : 0.7)) continue;
    const foot = soil(t) + 0.12;
    pipe(t, foot, top - (home ? 0.12 : 0.55), 0.034, rain);
    bar(up(t, 0.05, foot), up(t, 0.24, foot - 0.06), 0.034, rain);
    if (!home) box(t, -0.13, 0.13, top - 0.72, top - 0.5, -0.05, 0.17, rain);
    for (let y = foot + 1; y < Math.min(top - 0.8, ref + 9); y += 2.1) box(t, -0.055, 0.055, y, y + 0.04, -0.06, 0.095, rain);
  }
  // Where nobody shops: the meters and what leads to them.
  if (!shop && !lobby && pick(11) < 0.35) {
    const t = Math.min(len - 0.5, 0.55 + pick(12) * 0.5), y = soil(t) + 1.15, n = home ? 1 : 1 + Math.floor(pick(13) * 3);
    for (let k = 0; k < n; k++) { const s = t + k * 0.36; if (s > len - 0.3) break; box(s, -0.14, 0.14, y, y + 0.42, -0.08, 0.13, METAL); box(s, -0.085, 0.085, y + 0.17, y + 0.34, 0.13, 0.19, 0x5c6265); }
    pipe(t, y + 0.42, Math.min(top - 0.3, y + 2.4), 0.02, METAL, 0.03);
  }
  // Vents of kitchens and dryers, one above the other.
  if (pick(21) < 0.6) {
    const c = Math.floor(pick(22) * bays), t = c * bay + Math.min(0.28, bay * 0.1) + 0.12, tint = pick(23) < 0.5 ? 0xb9b8b2 : 0x4b4d4e;
    for (let k = shop ? 1 : 0; k < Math.min(floors, 5); k++) if (k || c !== door) { const y = ref + k * fh + fh * 0.86; if (y < top - 0.4) box(t, -0.1, 0.1, y, y + 0.17, -0.1, 0.075, tint); }
  }
  // A lamp and a bell beside the door.
  if (door >= 0 && !lobby) {
    const t = (door + 0.5) * bay, side = pick(31) < 0.5 ? -1 : 1, w = home ? 0.78 : 0.98;
    for (const s of home ? [side] : [-1, 1]) {
      const u = t + s * w;
      if (u < 0.1 || u > len - 0.1) continue;
      box(u, -0.05, 0.05, ref + 1.98, ref + 2.06, -0.08, 0.13, DARK); box(u, -0.065, 0.065, ref + 1.74, ref + 1.97, 0.04, 0.17, WARM); box(u, -0.08, 0.08, ref + 1.97, ref + 2.0, 0.02, 0.19, DARK);
    }
    box(t - side * w * 0.93, -0.055, 0.055, ref + 1.18, ref + (home ? 1.34 : 1.5), -0.08, 0.03, home ? DARK : METAL);
  }
  if (shop) {
    // Lamps on bent arms above the board, a hose connection for the fire brigade, and cables that somebody once pulled along the wall.
    const y = ref + fh * 0.985;
    if (pick(41) < 0.4 && y + 0.35 < top) for (let c = 0; c < bays; c++) { const t = (c + 0.5) * bay; bar(up(t, 0, y + 0.08), up(t, 0.3, y + 0.24), 0.014, DARK); bar(up(t, 0.3, y + 0.24), up(t, 0.46, y + 0.1), 0.014, DARK); box(t, -0.1, 0.1, y - 0.02, y + 0.08, 0.38, 0.56, DARK); }
    else if (pick(42) < 0.4) bar(up(0.2, 0.02, y + 0.09), up(len - 0.2, 0.02, y + 0.07), 0.012, DARK);
    if (floors > 3 && len > 9 && pick(43) < 0.5) {
      const t = Math.round(pick(44) * Math.max(0, Math.floor(bays / 3) - 1) + 1) * 3 * bay, g = soil(t) + 0.85;
      if (t < len - 0.3) { box(t, -0.2, 0.2, g - 0.12, g + 0.16, -0.08, 0.03, 0x8e1f18); for (const s of [-0.1, 0.1]) box(t + s, -0.05, 0.05, g - 0.04, g + 0.06, 0.03, 0.15, 0xb08a3c); }
    }
  } else if (floors > 1 && pick(51) < 0.3) {
    // Boxes of flowers under a few windows.
    for (let k = 1; k < floors && k <= FLOWER_ROWS; k++) for (let c = 0; c < bays; c++) if (hash(id + k * 13, c + 5) < 0.22) {
      const t = (c + 0.5) * bay, w = Math.min(0.55, bay * 0.22), y = ref + k * fh + fh * 0.13, green = [0x3d5a2c, 0x4c6330, 0x5a5a2a][(c + k) % 3];
      box(t, -w, w, y - 0.16, y, 0, 0.2, 0x5b4433);
      for (let j = 0; j < 5; j++) box(t - w + (j + 0.5) * w * 0.4, -w * 0.17, w * 0.17, y, y + 0.08 + 0.12 * hash(id + j, c + k), 0.03, 0.2, j % 2 && pick(52) < 0.6 ? 0xa8443a : green);
    }
  }
}
