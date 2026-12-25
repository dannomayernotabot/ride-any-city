import { RISE } from '../shared/types';
import { cut, type Ground, HOUSE, type Mask, PLAIN, type Surf, WATER } from './geom';
import { inside, minus, type Near, type Plan } from './kerbs';

/** Keep the whole bank behind the kerb, leaving at least 1.2 m for walking. */
export function plough(plan: Plan, cleared: Near[], g: Ground, mask: Mask, curb: Surf, snow: number) {
  const drifts: number[] = [], keep = [plan.roads, plan.walks, ...cleared], tile = [1, 0, 0, -1, 0, g.size, 0, 1, 0, 0, -1, g.size];
  for (const e of plan.kerbs) {
    const { ax, az, bx, bz, nx, nz, of: l } = e;
    if (!l || l.dirt || (!l.walk && l.rank < 3)) continue;
    const len = Math.hypot(bx - ax, bz - az), width = l.walk ? Math.min(1.3, l.walk - 1.2) : 1.3;
    if (len < 4 || width < .9) continue;
    const span = inside(e, tile, width);
    if (!span) continue;
    const dx = (bx - ax) / len, dz = (bz - az) / len, flip = dz * nx < dx * nz;
    let free: [number, number][] = [[span[0] * len, span[1] * len]];
    // Cut the whole width of the bank against the actual paving, including the round ends of lanes and paths.
    const box = [ax, az, bx, bz, ax + nx * width, az + nz * width, bx + nx * width, bz + nz * width], k = ax * nx + az * nz;
    for (const places of keep) for (const [p] of places.at(box)) {
      if (places === plan.walks && p.of === l) continue;
      const part = cut(cut(p.poly, nx, nz, -k - .02), -nx, -nz, k + width);
      if (!part.length) continue;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < part.length; i += 2) {
        const s = (part[i] - ax) * dx + (part[i + 1] - az) * dz;
        lo = Math.min(lo, s); hi = Math.max(hi, s);
      }
      free = minus(free, [lo - 1, hi + 1]);
      if (!free.length) break;
    }
    for (const [a, b] of free) {
      if (b - a < 4) continue;
      const base = l.walk ? RISE.walk : 0, cx = ax + nx * width * .53, cz = az + nz * width * .53;
      // A broad avenue can have no raised sidewalk. Keep its banks to the built-up stretches.
      if (!l.walk) {
        const x = cx + dx * (a + b) / 2, z = cz + dz * (a + b) / 2;
        let town = false;
        for (let d = 3; d < 24; d += 3) if (mask.at(x + nx * d, z + nz * d) & HOUSE) { town = true; break; }
        if (!town) continue;
      }
      // Follow sharp folds in the hillside so the snow never spans a hollow above the wheel.
      const ts = [a], steps = Math.ceil((b - a - 3) / 3.6);
      const height = (v: number) => g.height(cx + dx * v, cz + dz * v);
      const add = (s: number) => {
        const t = ts[ts.length - 1], m = (t + s) / 2;
        if (s - t > .5 && Math.abs(height(m) - (height(t) + height(s)) / 2) > .025) { add(m); add(s); }
        else ts.push(s);
      };
      for (let i = 0; i <= steps; i++) add(a + 1.5 + (b - a - 3) * i / steps);
      add(b);
      let px = 0, pz = 0, pr = 0, ph = 0;
      for (const [i, s] of ts.entries()) {
        const x = cx + dx * s, z = cz + dz * s;
        const cap = Math.min(1, (s - a) / 1.5, (b - s) / 1.5), swell = .8 + .13 * Math.sin(x * .53 + z * .71) + .07 * Math.cos(z - x * 1.8);
        const r = width * (.17 + cap * (.15 + swell * .14)), h = (mask.at(x, z) & (HOUSE | WATER)) ? 0 : Math.min(snow * .78, r * .74) * swell * cap;
        const join = i && (ph || h);
        if (join) drifts.push(px, pz, pr, ph, x, z, r, h, base);
        px = x; pz = z; pr = r; ph = h;
        for (let j = 0; j <= 4; j++) {
          const u = (j - 2) * .5, tip = (1 - cap) * (s - a < 1.5 ? -1 : 1);
          const X = x + nx * r * u - dx * tip * u * u * .35, Z = z + nz * r * u - dz * tip * u * u * .35;
          const slope = 2 * u * h / r, along = tip * .24, up = 1 / Math.hypot(1, slope, along);
          const v = curb.vert(X, g.height(X, Z) + base + h * (1 - u * u) - .035, Z, (nx * slope + dx * along) * up, up, (nz * slope + dz * along) * up, s, u, 0xbcc2c8, PLAIN);
          if (j && join) { if (flip) curb.quad(v - 6, v - 5, v, v - 1); else curb.quad(v - 6, v - 1, v, v - 5); }
        }
      }
    }
  }
  return drifts.length ? new Float32Array(drifts) : undefined;
}
