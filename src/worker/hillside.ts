import type { House } from './buildings';
import type { Ground } from './geom';
import type { Occupied } from './streets';
import { areaOf } from './rings';

/** A long wall can cross the crest of a bank between two low corners. */
export function grade(r: number[], g: Ground, corners = true) {
  let low = Infinity, high = -Infinity;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const x = r[i], z = r[i + 1], dx = r[j] - x, dz = r[j + 1] - z;
    const n = Math.ceil(Math.sqrt(dx * dx + dz * dz) / 2);
    const start = corners || x < 0 || z < 0 || x > g.size || z > g.size ? 0 : 1;
    for (let k = start; k < n; k++) {
      const a = x + k / n * dx, c = z + k / n * dz;
      const y = g.beyond && (a < 0 || c < 0 || a > g.size || c > g.size) ? g.beyond(a, c) : g.height(a, c);
      low = Math.min(low, y); high = Math.max(high, y);
    }
  }
  return { low, high };
}

/** Split a long block along its own axes. Only cut through a single
 * corridor: a line through several wings would close off a courtyard. */
export function stepWing(b: House, g: Ground) {
  const r = b.rings[0];
  if (r.length > 512) return;
  let x = 0, z = 0, longest = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], len = Math.hypot(dx, dz);
    if (len > longest) { longest = len; x = dx / len; z = dz / len; }
  }
  let best = 1.2, wings: number[][] | undefined;
  for (const [u, v] of [[x, z], [-z, x]]) {
    const along: number[] = [];
    for (let i = 0; i < r.length; i += 2) along.push(r[i] * u + r[i + 1] * v);
    const a = Math.min(...along), d = Math.max(...along) - a;
    if (d < 30) continue;
    for (const t of [.5, .4, .6, .3, .7]) {
      const mid = a + d * t;
      const hits: { i: number; x: number; z: number; at: number }[] = [];
      for (let i = 0, j = along.length - 1; i < along.length; j = i++) {
        if (Math.abs(along[i] - mid) < .15) { hits.length = 0; break; }
        if ((along[i] > mid) === (along[j] > mid)) continue;
        const f = (mid - along[j]) / (along[i] - along[j]);
        const x = r[2 * j] + f * (r[2 * i] - r[2 * j]), z = r[2 * j + 1] + f * (r[2 * i + 1] - r[2 * j + 1]);
        hits.push({ i: 2 * i, x, z, at: z * u - x * v });
      }
      hits.sort((a, b) => a.at - b.at);
      for (let k = 1; k < hits.length; k += 2) {
        let p = hits[k - 1], q = hits[k];
        if (p.i > q.i) [p, q] = [q, p];
        const left = [p.x, p.z, ...r.slice(p.i, q.i), q.x, q.z];
        const right = [q.x, q.z, ...r.slice(q.i), ...r.slice(0, p.i), p.x, p.z];
        if (Math.min(Math.abs(areaOf(left)), Math.abs(areaOf(right))) < b.area * .2) continue;
        const one = grade(left, g), two = grade(right, g);
        const gain = Math.abs(Math.max(one.high, one.low + b.h - 1.6) - Math.max(two.high, two.low + b.h - 1.6)) - Math.abs(p.at - q.at) * .012;
        if (gain > best) { best = gain; wings = [left, right]; }
      }
    }
  }
  if (!wings) return;
  b.stepped = true;
  b.shape = 'flat';
  b.rings = [wings[0]];
  b.area = Math.abs(areaOf(wings[0]));
  return { ...b, rings: [wings[1]], area: Math.abs(areaOf(wings[1])) };
}

/** The scan matches the outline, but the coarse ground blends the street
 * into the back yard. Cut only the excess from the supporting triangle.
 * Don't move a shared edge, a road or the datum of a relative survey. */
export function pads(list: House[], g: Ground, road: Occupied) {
  const { n, cell, h } = g, w = n + 1;
  const cuts: { b: House; limit: number }[] = [];
  for (const b of list) {
    const profile = b.profile, deck = b.deck, height = profile?.h ?? deck?.h ?? b.book?.height ?? b.measured;
    if (!height || b.min || b.podium || b.cover || b.use === 'small' || b.use === 'parking') continue;
    let low = Infinity, high = -Infinity;
    const r = b.rings[0];
    for (let i = 0; i < r.length; i += 2) {
      const y = g.height(r[i], r[i + 1]);
      low = Math.min(low, y); high = Math.max(high, y);
    }
    const ref = low + .6 * Math.min(high - low, 2.5);
    b.datum = ref;
    const top = (profile?.base ?? deck?.base ?? ref) + height - (profile?.rise ?? 0);
    if ((top > high + 4 && b.area < 400) || top < low + 2 || (deck && Math.abs(ref - deck.base) > 4 && ref + b.h > high + 5)) continue;
    cuts.push({ b, limit: top - 2.46 });
  }
  let changed = false;
  for (const { b, limit } of cuts) {
    for (const ring of b.rings) for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const x = ring[i], z = ring[i + 1], dx = ring[j] - x, dz = ring[j + 1] - z, m = Math.ceil(Math.hypot(dx, dz) / 2);
      for (let k = 0; k < m; k++) {
        const a = x + dx * k / m, c = z + dz * k / m, over = g.height(a, c) - limit;
        if (over <= 0 || a <= 0 || c <= 0 || a >= g.size || c >= g.size) continue;
        const u = Math.floor(a / cell), v = Math.floor(c / cell), f = a / cell - u, t = c / cell - v, o = u + v * w;
        const weights = [Math.max(0, 1 - f - t), Math.min(f, 1 - t), Math.min(t, 1 - f), Math.max(0, f + t - 1)];
        let sum = 0;
        for (let l = 0; l < 4; l++) {
          const X = u + l % 2, Z = v + (l >> 1);
          if (!X || !Z || X === n || Z === n || road(X * cell, Z * cell)) weights[l] = 0;
          sum += weights[l] ** 2;
        }
        if (sum < .1) continue;
        for (let l = 0; l < 4; l++) h[o + l % 2 + (l >> 1) * w] -= over * weights[l] / sum;
        changed = true;
      }
    }
  }
  if (changed) g.resetSlopes();
}
