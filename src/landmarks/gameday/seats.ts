// Where people sit. The numbers are those of decks() in pioneer.ts: 48 bays around the field, bay 0 begins in the east and they
// go on over the south (12), the west (24) and the north (36). Each bay has up to three decks, one over the other.

type P3 = [number, number, number];
/** Levels 0 to 2 from below. */
export interface Deck { bay: number; level: 0 | 1 | 2; rows: number; /** Two at the front, then two at the back: front of the bay's first edge, front of its second, back of the second, back of the first. */ corners: [P3, P3, P3, P3] }

const BAYS = 48, ANGLE = (Math.PI * 2) / BAYS, PITCH = 0.492, AISLE = 0.075, ROWS = [31, 23, 31], STEPS = 18;
const at = (j: number, k: number, y: number): P3 => {
  const u = Math.cos(j * ANGLE), v = Math.sin(j * ANGLE), d = (u ** 4 + v ** 4) ** 0.25;
  return [(u / d) * (35 + 71 * k), y, (v / d) * (66 + 54 * k)];
};
const mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export const DECKS: Deck[] = [];
for (let bay = 0; bay < BAYS; bay++) {
  const s = Math.abs(Math.sin((bay + 0.5) * ANGLE)), levels = s > 0.77 ? 2 : 3;
  for (const level of [0, 1, 2] as const) {
    // The passage to the field takes the place of three lower decks.
    if (level >= levels || (level === 0 && bay >= 37 && bay <= 39)) continue;
    const lo = [0, 0.36, 0.58][level], hi = [0.42, 0.66, 1][level], y = [2.5, 17, 28][level], top = [14, 25, 48 - 10 * s ** 3][level];
    DECKS.push({ bay, level, rows: ROWS[level], corners: [at(bay, lo, y), at(bay + 1, lo, y), at(bay + 1, hi, top), at(bay, hi, top)] });
  }
}
/** How far a place is from the middle of the two beams that lean against the northern tower, seen from above. */
const leans = (x: number, z: number) => { const foot = x > 0 ? 31 : 26; return Math.abs(x) - foot + ((foot - 7) * (-77 - z)) / 30; };
/** Half the width of the northern steps at this z, or 0 where there are none. */
const steps = (z: number) => { const j = (-77.2 - z) / 1.47; return j < 0 || j > STEPS ? 0 : (53 - Math.floor(j) * 1.67) / 2; };

/** The visitors' corner: low in the south-east, not far from their bench. */
export const red = (bay: number, level: number) => (bay === 5 || bay === 6) && level < 2;

/** at: x, y, z of the feet and the yaw, four numbers for each seat. level 3 is the steep steps in the north, which all count as bay 36. row counts from the front. */
export interface Seats { count: number; at: Float32Array; bay: Uint8Array; level: Uint8Array; row: Uint8Array; /** Where each deck of DECKS begins, and then where the northern steps do. */ from: number[] }

/** All seats, deck by deck and row by row from the front. After each deck there is a pause. */
export function* seats(): Generator<void, Seats> {
  const most = 80000, out: Seats = { count: 0, at: new Float32Array(most * 4), bay: new Uint8Array(most), level: new Uint8Array(most), row: new Uint8Array(most), from: [] };
  const put = (p: P3, yaw: number, bay: number, level: number, row: number) => {
    const i = out.count++; out.at.set(p, i * 4); out.at[i * 4 + 3] = yaw; out.bay[i] = bay; out.level[i] = level; out.row[i] = row;
  };
  for (const { bay, level, rows, corners: [a, b, c, d] } of DECKS) {
    out.from.push(out.count);
    for (let r = 0; r < rows; r++) {
      const k = (r + 0.5) / rows, l = mix(a, d, k), m = mix(b, c, k), n = Math.floor((Math.hypot(m[0] - l[0], m[2] - l[2]) * (1 - AISLE)) / PITCH);
      for (let i = 0; i < n; i++) {
        // The stairs run along the first edge, and halfway up a tunnel opens.
        const u = AISLE + ((1 - AISLE) * (i + 0.5)) / n; if (u > 0.4 && u < 0.64 && k > 0.27 && k < 0.5) continue;
        const p = mix(l, m, u), f = mix(a, b, u), e = mix(d, c, u);
        // Under the northern steps nobody sees anything.
        if (Math.abs(p[0]) < steps(p[2]) + 0.4 || (level === 0 && p[2] < -70 && Math.abs(leans(p[0], p[2])) < 2.2)) continue;
        put(p, Math.atan2(f[0] - e[0], e[2] - f[2]), bay, level, r);
      }
    }
    yield;
  }
  out.from.push(out.count);
  for (let r = 0; r < STEPS; r++) {
    const z = -78 - r * 1.47, half = (53 - r * 1.67) / 2, y = Math.max(12.48 + r * 0.87, 17 + (-85.4 - z) * 0.476), k = (-77 - z) / 30;
    for (let x = -half + 0.4; x < half - 0.3; x += PITCH) {
      // Two leaning beams, the tower and an aisle in the middle keep some places free.
      if (Math.abs(leans(x, z)) < 3.6 && Math.abs(8 + 37 * k - y) < 5) continue;
      if ((z < -98.4 && Math.abs(x) < 10.6) || Math.abs(x) < 0.7) continue;
      put([x, y, z], Math.PI, 36, 3, r);
    }
  }
  return out;
}
