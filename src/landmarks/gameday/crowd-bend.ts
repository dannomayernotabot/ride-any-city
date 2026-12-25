// Bends the people of the crowd into their poses. tools/crowd.mjs does it to take their pictures, and crowd.ts once more for
// the shapes that one sees from close by: bones are a much smaller file than every point in every pose.

/** The points of one person at rest: place, direction, which four bones they hang on and how much (0 to 255). */
export interface Rest { P: ArrayLike<number>; M: ArrayLike<number>; J: ArrayLike<number>; K: ArrayLike<number> }
/** Twelve numbers for each bone, three rows of four, then where the right hand is, which way its fingers point, and where a towel flies: in turns around the hand, below 0 if there is none. */
export type Bones = ArrayLike<number>;
/** A towel is a strip of so many pairs of points. They are the last ones, folded away in the hand of whoever waves none. */
export const FOLDS = 4;

/** Every point in this pose: P where it is, M which way it faces. */
export function bend({ P: p, M: m, J, K }: Rest, bones: Bones, count: number): { P: Float32Array; M: Float32Array } {
  const n = p.length / 3, P = new Float32Array((n + FOLDS * 2) * 3), M = new Float32Array((n + FOLDS * 2) * 3);
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const w = K[i * 4 + j] / 255; if (!w) continue;
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = m[i * 3], c = m[i * 3 + 1], d = m[i * 3 + 2];
    for (let e = 0; e < 3; e++) { const o = J[i * 4 + j] * 12 + e * 4; P[i * 3 + e] += w * (bones[o] * x + bones[o + 1] * y + bones[o + 2] * z + bones[o + 3]); M[i * 3 + e] += w * (bones[o] * a + bones[o + 1] * c + bones[o + 2] * d); }
  }
  const h = count * 12, cloth = bones[h + 6], flies = cloth >= 0 ? 1 : 0;
  for (let f = 0; f < FOLDS; f++) for (const e of [0, 1]) {
    const i = (n + f * 2 + e) * 3, k = f / (FOLDS - 1), a = Math.max(0, cloth) * Math.PI * 2 - f * 0.32, far = flies * k * 0.52;
    P[i] = bones[h] + bones[h + 3] * 0.08 + Math.cos(a) * far; P[i + 1] = bones[h + 1] + bones[h + 4] * 0.08 + (e - 0.5) * flies * (0.05 + 0.24 * k) - 0.12 * far; P[i + 2] = bones[h + 2] + bones[h + 5] * 0.08 + Math.sin(a) * far;
    M[i] = -Math.sin(a); M[i + 1] = 0.3; M[i + 2] = Math.cos(a);
  }
  return { P, M };
}
