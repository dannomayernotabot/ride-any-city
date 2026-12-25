import { type Flag, CLOTH, MODE } from './field-cloth';
import { BLANK, DIGIT, HIGH, NORTH, SOUTH, type Spot, WIDE, WING } from './field-ink';
import { between, DOWN, type Face, FX, type P3, type Paint, type Sheet } from './field-print';
import { DECKS } from './seats';
import { COLOURS, POSTS, TUNNEL } from './types';

// Team colours on what is already there: the padded wall, the way in, the edges of the upper decks, the posts, the tower and the
// back of the southern board; and where all the flags are.

const { navy, green, white } = COLOURS;
const TURN = Math.PI / 24;
/** A point on the stands at an edge between two bays, as in seats.ts. */
const at = (j: number, k: number, y: number): P3 => { const u = Math.cos(j * TURN), v = Math.sin(j * TURN), d = (u ** 4 + v ** 4) ** 0.25; return [(u / d) * (35 + 71 * k), y, (v / d) * (66 + 54 * k)]; };
const NAVY: Paint = { base: navy, trim: green, fill: white, fx: FX.print }, LIME: Paint = { base: green, trim: green, fill: green, fx: FX.print }, FEATHERS: Paint = { base: navy, trim: white, fill: green, fx: FX.print };
const TWELVE: Spot = { x: DIGIT.w, y: DIGIT.y, w: DIGIT.w * 2, h: DIGIT.h };

/** Stuffed mats side by side, about a metre and a quarter wide each. what: pictures over some of them, from x to x2, in metres. */
function mats(s: Sheet, a: P3, b: P3, high: number, what: { x: number; x2: number; y: number; y2: number; spot: Spot; paint: Paint; flip?: boolean }[] = []) {
  const { face, long } = between(a, b), n = Math.max(1, Math.round(long / 1.25)), one = long / n, soft = 0.34;
  for (let i = 0; i < n; i++) {
    const from = i * one, to = from + one, cuts = [from, to, ...what.flatMap((q) => [q.x, q.x2]).filter((x) => x > from + 1e-3 && x < to - 1e-3)].sort((p, q) => p - q);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const x = cuts[c], x2 = cuts[c + 1], bend: [number, number] = [((x - from) / one - 0.5) * 2 * soft, ((x2 - from) / one - 0.5) * 2 * soft], q = what.find((p) => p.x <= x + 1e-3 && p.x2 >= x2 - 1e-3);
      if (!q) { s.put(face, x, 0, x2 - x, high, NAVY, undefined, bend); continue; }
      const u = (v: number) => { const k = (v - q.x) / (q.x2 - q.x); return (q.spot.x + (q.flip ? 1 - k : k) * q.spot.w) / WIDE; };
      s.put(face, x, 0, x2 - x, q.y, NAVY, undefined, bend); s.put(face, x, q.y2, x2 - x, high - q.y2, NAVY, undefined, bend);
      s.put(face, x, q.y, x2 - x, q.y2 - q.y, q.paint, [u(x), q.spot.y / HIGH, u(x2), (q.spot.y + q.spot.h) / HIGH], bend);
    }
  }
  // A green roll along the top.
  const r = face.r, out: P3 = [-r[2], 0, r[0]], by = (k: number): P3 => [a[0] + out[0] * k, a[1] + 0.14, a[2] + out[2] * k];
  s.put({ o: by(0.05), r, d: DOWN }, 0, 0, long, 0.16, LIME); s.put({ o: by(-0.65), r, d: out }, 0, 0, long, 0.7, LIME);
}
/** What stands on a stretch of wall: a word where there is room, wings or a 12 where there is less. */
function sign(long: number, high: number, n: number) {
  const m = long / 2, wide = Math.min(long - 1.2, 7.6), tall = (wide / NORTH.w) * NORTH.h, y = (high - tall) / 2;
  if (long > 6.4 && n % 2 === 0) return [{ x: m - wide / 2, x2: m + wide / 2, y, y2: y + tall, spot: n % 4 ? SOUTH : NORTH, paint: NAVY }];
  if (n % 4 === 1 || long < 3) { const h = 1.9, w = h * 1.35; return [{ x: m - w / 2, x2: m + w / 2, y: (high - h) / 2, y2: (high + h) / 2, spot: TWELVE, paint: NAVY }]; }
  const w = 1.95; return [{ x: m - w - 0.1, x2: m - 0.1, y: 0.25, y2: 2, spot: WING, paint: FEATHERS, flip: true }, { x: m + 0.1, x2: m + w + 0.1, y: 0.25, y2: 2, spot: WING, paint: FEATHERS }];
}

/** How far around a line of words has come, in metres; one line is 48 of them. */
let run = 0;
function band(s: Sheet, a: P3, b: P3, high: number) {
  const { face, long } = between(a, b), k = 1 / 48; s.put(face, 0, 0, long, high, { base: 0, trim: 0, fill: 0, fx: FX.run }, [run * k, 0, (run + long) * k, 1]); run += long;
}
/** The two bays in the middle of each side, where the score stands in the line of words: the planes of both, from left to right. */
export const MIDDLE = [[47, 0], [23, 24]].map((bays) => bays.map((j) => between(at(j, 0.352, 16.95), at(j + 1, 0.352, 16.95))));

export function* walls(s: Sheet, ground: (x: number, z: number) => number): Generator<void, void> {
  const K = -0.0085, high = 2.42; run = 0;
  for (let j = 0; j < 48; j++) if (j < 37 || j > 39) { const a = at(j, K, high + 0.03), b = at(j + 1, K, high + 0.03); mats(s, a, b, high, sign(Math.hypot(a[0] - b[0], a[2] - b[2]), high, j + 1)); if (j % 12 === 11) yield; }
  // Both sides of the way in, and what lies between them and the wall.
  const z0 = TUNNEL.turf - 0.3, z1 = -124, left = TUNNEL.from + 0.12, right = TUNNEL.to - 0.12, up = high + 0.03, n = 6;
  mats(s, at(37, K, up), [left, up, z0], high); mats(s, [right, up, z0], at(40, K, up), high);
  for (let i = 0; i < n; i++) {
    const p = z0 + ((z1 - z0) * i) / n, q = z0 + ((z1 - z0) * (i + 1)) / n, y = (x: number, z: number) => Math.max(0, ground(x, z)) + up;
    mats(s, [left, y(left, p), p], [left, y(left, q), q], high, sign(p - q, high, i * 2)); mats(s, [right, y(right, q), q], [right, y(right, p), p], high, sign(p - q, high, i * 2 + 2));
  }
  yield;
  // Words run along the front of the upper decks and of the steep steps in the north. They begin at the gap below the tower, where the ring is open.
  for (const [level, k, y] of [[1, 0.352, 16.95], [2, 0.572, 27.95]] as const) for (const { bay } of DECKS.filter((d) => d.level === level).sort((a, b) => ((a.bay + 12) % 48) - ((b.bay + 12) % 48))) {
    const a = at(bay, k, y), b = at(bay + 1, k, y); if (a[2] < 0 && Math.min(Math.abs(a[0]), Math.abs(b[0])) < 21) continue;
    if (level === 1 && [47, 0, 23, 24].includes(bay)) { run += Math.hypot(a[0] - b[0], a[2] - b[2]); continue; } band(s, a, b, 1.5);
  }
  band(s, [-26.6, 12.1, -76.95], [26.6, 12.1, -76.95], 1.55); yield;
  // The posts get a round neck, and a mat around the foot.
  for (const e of [-1, 1]) {
    const p = (y: number, z: number): P3 => [0, y, z * e]; s.pipe([p(0, 56.7), p(1.5, 56.7), p(1.72, 56.66), p(1.92, 56.48), p(2.9, 55.16), p(3.05, 54.97), p(3.12, POSTS.z)], 0.185, { base: 0xffc720, trim: 0, fill: 0, fx: FX.print });
    const h = 0.36, c = 56.7 * e, y = 1.95, four: P3[] = [[-h, y, c + h], [h, y, c + h], [h, y, c - h], [-h, y, c - h]];
    for (let i = 0; i < 4; i++) { const { face } = between(four[i], four[(i + 1) % 4]); s.put(face, 0, 0, 2 * h, 0.12, LIME); s.put(face, 0, 0.12, 2 * h, 0.55, NAVY); s.picture(face, 0, 0.67, 2 * h, 0.52, TWELVE, NAVY); s.put(face, 0, 1.19, 2 * h, 0.7, NAVY); }
  }
  // Numbers on the orange markers beside the field.
  for (const side of [-1, 1]) for (let i = -4; i <= 4; i++) {
    const x = side * 26.472, z = i * 9.144, f: Face = { o: [x, 0.455, z - side * 0.2], r: [0, 0, side], d: DOWN }; s.line(f, 0, 0, 0.4, 0.365, `${50 - Math.abs(i) * 10}`, 0.21, { base: 0xf05a1e, trim: 0xf05a1e, fill: white, fx: FX.print });
  }
  // A big 12 on the tower, inside and towards the city, and the name on the back of the southern board.
  const inside: Face = { o: [-9.6, 59.2, -98.8], r: [1, 0, 0], d: DOWN }; s.put(inside, 0, 0, 19.2, 0.6, LIME); s.line(inside, 0, 0.6, 19.2, 11.2, '12', 8.2, NAVY); s.put(inside, 0, 11.8, 19.2, 0.6, LIME);
  const north: Face = { o: [7.3, 50, -111.3], r: [-1, 0, 0], d: DOWN }, w = 14.6; s.put(north, 0, 0, w, 0.7, LIME); s.line(north, 0, 0.7, w, 15, '12', 10.6, NAVY);
  s.picture(north, 0, 15.7, w / 2, 6.4, WING, FEATHERS, true); s.picture(north, w / 2, 15.7, w / 2, 6.4, WING, FEATHERS); s.put(north, 0, 22.1, w, 2.2, NAVY); s.picture(north, 0, 24.3, w, 2.1, NORTH, NAVY); s.put(north, 0, 26.4, w, 1.4, NAVY); s.picture(north, 0, 27.8, w, 2.1, SOUTH, NAVY); s.put(north, 0, 29.9, w, 1.6, NAVY); s.put(north, 0, 31.5, w, 0.7, LIME);
  const south: Face = { o: [-26.5, 47, 111.65], r: [1, 0, 0], d: DOWN }; s.put(south, 0, 0, 53, 0.8, LIME); s.put(south, 0, 0.8, 53, 1.4, NAVY); s.picture(south, 0, 2.2, 53, 7.6, NORTH, NAVY); s.line(south, 0, 9.8, 53, 9.4, 'GAME DAY', 5, { ...NAVY, fill: green, trim: navy }); s.put(south, 0, 19.2, 53, 0.8, LIME); yield;
  // Rows of floodlights under the edges of both roofs.
  for (const side of [-1, 1]) for (let i = 3; i < 29; i++) if (i % 3 !== 1) {
    const p = (q: number): P3 => { const t = (q - 16) / 16, k = 1 - t * t; return [side * (52 + 4 * t * t), 35 + 26 * k - 1.45, t * 111 - 2]; }, a = p(side > 0 ? i + 0.06 : i + 0.94), b = p(side > 0 ? i + 0.94 : i + 0.06), { face, long } = between(a, b);
    s.put({ ...face, d: [side * 0.55, -0.835, 0] }, 0, 0, long, 1.1, { base: white, trim: white, fill: white, fx: FX.lamp }, [BLANK.x / WIDE, 0.25, BLANK.x / WIDE, 0.75]);
  }
}

export function flagList(small: boolean, spots: (bay: number, row: number, across: number) => P3): Flag[] {
  const out: Flag[] = [], { flag, hang, swing } = MODE, kinds = [CLOTH.navy, CLOTH.green, CLOTH.wing, CLOTH.white];
  // The largest one stands above the southern board, another on the tower.
  out.push({ x: 0, y: 46.8, z: 110, wide: 17, high: 10.5, pole: 25, mode: flag, cloth: CLOTH.navy }, { x: 0, y: 59, z: -104, wide: 9.5, high: 5.8, pole: 15, mode: flag, cloth: CLOTH.navy });
  for (const side of [-1, 1]) for (let i = 1; i < 32; i += small ? 4 : 2) { const t = (i - 16) / 16, k = 1 - t * t; out.push({ x: side * (57 + 26 * k), y: 35 + 26 * k + 2 + 9.1 * k + 0.9, z: t * 111 - 2, wide: 5, high: 3, pole: 6.2, mode: flag, cloth: kinds[((i >> 1) + (side > 0 ? 1 : 0)) % 4] }); }
  // Banners under the edges of the roofs, over the heads of the crowd.
  for (const side of [-1, 1]) for (let i = 6; i < 27; i += small ? 2 : 1) { const t = (i + 0.5 - 16) / 16, k = 1 - t * t; out.push({ x: side * (52.6 + 4 * t * t), y: 35 + 26 * k - 2.9, z: t * 111 - 2, wide: 3.1, high: 4.7, pole: 0, mode: hang, cloth: [CLOTH.white, CLOTH.navy, CLOTH.pale, CLOTH.green, CLOTH.wing][(i + (side > 0 ? 2 : 0)) % 5], turn: side * Math.PI / 2 }); }
  // Along the back of the lower stands at both ends.
  for (const south of [0, 24]) for (let j = 7; j <= 17; j += small ? 2 : 1) { const p = at(j + south, 0.655, 24.8); if (Math.abs(p[0]) > 28) out.push({ x: p[0], y: p[1], z: p[2], wide: 4, high: 2.4, pole: 6.5, mode: flag, cloth: kinds[j % 4] }); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.push({ x: x * POSTS.half, y: POSTS.top - 0.12, z: z * POSTS.z, wide: 1.07, high: 0.1, pole: 0.15, mode: flag, cloth: CLOTH.plain });
  // Fans wave theirs in the lower rows.
  for (let i = 0; i < (small ? 18 : 64); i++) { const bay = (i * 11 + (i >> 4)) % 48; if ((bay >= 34 && bay <= 40) || bay === 5 || bay === 6) continue; const [x, y, z] = spots(bay, 1 + ((i * 7) % 24), 0.12 + ((i * 0.37) % 0.26)); out.push({ x, y: y + 0.9, z, wide: 1.9, high: 1.2, pole: 2.6, mode: swing, cloth: kinds[i % 4] }); }
  return out;
}
