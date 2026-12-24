// Trees that came later than their square (worker/late.ts) grow out of the ground, the nearest first.

/** So many metres each second goes the news. */
const FAST = 320, LAST = 4;
/** How long a tree takes. From afar nobody sees it grow. */
const slow = (d: number) => (d > 420 ? 0.35 : 1.3);
/** After so many seconds all of them are as high as they should be. */
export const GROWN = LAST + 0.4;
/** A block of trees as it looks some seconds after it came, seen from x, z: smaller ones, and without those that have not begun. The block itself once all are grown. wide: how many numbers a tree has (scene/props.ts). */
export function sprout(a: Float32Array, wide: number, age: number, x: number, z: number): Float32Array {
  const out = new Float32Array(a.length);
  let n = 0, whole = true;
  for (let i = 0; i < a.length; i += wide) {
    const d = Math.hypot(a[i] - x, a[i + 2] - z), t = Math.min(1, (age - Math.min(LAST, d / FAST)) / slow(d)), s = t * (2 - t);
    if (t < 1) whole = false;
    if (t <= 0) continue;
    for (let k = 0; k < wide; k++) out[n + k] = a[i + k];
    // Its size, and where somebody has measured it its crown and trunk. The height it will reach stays, because that tells which tree it is.
    out[n + 3] *= s;
    if (a[i + 6] >= 0) for (const k of [8, 9]) out[n + k] *= s;
    n += wide;
  }
  return whole ? a : out.subarray(0, n);
}
