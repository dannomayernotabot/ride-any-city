import { RISE } from '../shared/types';
import { cut, type Ground, HOUSE, type Mask, PLAIN, type Surf, WATER } from './geom';
import { inside, minus, type Near, type Plan } from './kerbs';

/** Keep the whole bank behind the kerb, leaving at least 1 m for walking. */
export function plough(plan: Plan, cleared: Near[], g: Ground, mask: Mask, curb: Surf, snow: number, under: (x: number, z: number) => boolean) {
  const offset = curb.count, first = curb.idx.n, keep = [plan.roads, plan.walks, ...cleared], tile = [1, 0, 0, -1, 0, g.size, 0, 1, 0, 0, -1, g.size];
  for (const e of plan.kerbs) {
    const { ax, az, bx, bz, nx, nz, of: l } = e;
    if (!l || l.dirt || (!l.walk && l.rank < 3)) continue;
    const len = Math.hypot(bx - ax, bz - az), width = l.walk ? Math.min(1.3, l.walk - 1) : 1.3;
    if (len < 4 || width < .66) continue;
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
      // Cut out blocked stretches before shaping the ends. A low section through a house leaves a flat sliver.
      const steps = Math.ceil((b - a) / 1.5), step = (b - a) / steps;
      let from = a;
      for (let i = 0; i <= steps; i++) {
        const end = a + step * i, mid = end + step / 2, x = cx + dx * mid, z = cz + dz * mid;
        if (i < steps && !(mask.at(x, z) & (HOUSE | WATER)) && !under(x, z)) continue;
        if (end - from >= 4) bank(from, end);
        from = end + step;
      }

      function bank(lo: number, hi: number) {
        const start = curb.count, heap = hi - lo < 5, cap = .75, n = heap ? 2 : Math.ceil((hi - lo - 2 * cap) / 3);
        // Two close sections turn the crest down and round the corners, all inside the cleared interval.
        const row = (s: number, tip: number, lift: number) => {
          const x = ax + dx * s, z = az + dz * s;
          const wave = Math.sin(x * .53 + z * .71), lump = Math.cos(z - x * 1.8);
          const h = Math.min(snow * .85, .36 + .054 * wave + .033 * lump);
          const room = width - .64, edge = .03 + room * (.06 + .05 * lump);
          const wide = (width - edge - room * (.08 - .07 * wave)) * (1 - .24 * Math.abs(tip));
          const crest = .36 + .045 * lump;
          const point = (j: number, u: number, depth: number, rgb: number) => {
            const off = edge + wide * u + (width - edge) * .12 * Math.abs(tip), along = .64 * tip * width * (u - .5) ** 2;
            const X = x + nx * off + dx * along, Z = z + nz * off + dz * along;
            const v = curb.vert(X, g.height(X, Z) + base + (depth && lift ? depth * lift : -.025), Z, 0, 0, 0, s, u, rgb, PLAIN);
            if (j && v >= start + 5) {
              // Run the diagonal from each corner up to the shoulder.
              if ((j === 4 && v < start + 10) || (j === 1 && tip === -1)) {
                if (flip) curb.quad(v - 5, v, v - 1, v - 6);
                else curb.quad(v - 5, v - 6, v - 1, v);
              } else if (flip) curb.quad(v - 6, v - 5, v, v - 1);
              else curb.quad(v - 6, v - 1, v, v - 5);
            }
          };
          point(0, 0, 0, 0x787775);
          point(1, crest * .4, h * (.72 + .05 * wave), 0xa1a4a5);
          point(2, crest, h, 0xd5dce3);
          point(3, .67, h * (.62 - .07 * lump), 0xd5dce3);
          point(4, 1, 0, 0xb3b8bc);
        };
        row(lo, 1, 0); row(lo + .31, .4, .68);
        // Keep the foot against the pavement where the street changes grade.
        const height = (s: number) => g.height(cx + dx * s, cz + dz * s);
        const lift = (s: number) => heap ? 1 - .4 * ((2 * s - lo - hi) / (hi - lo)) ** 2 : 1;
        const body = (a: number, b: number) => {
          const m = (a + b) / 2;
          if (b - a > .5 && Math.abs(height(m) - (height(a) + height(b)) / 2) > .025) {
            body(a, m); body(m, b);
          } else row(b, 0, lift(b));
        };
        row(lo + cap, 0, lift(lo + cap));
        let prev = lo + cap;
        for (let i = 1; i <= n; i++) {
          const s = lo + cap + (hi - lo - 2 * cap) * i / n;
          body(prev, s); prev = s;
        }
        row(hi - .31, -.4, .68); row(hi, -1, 0);
        normals(curb, start, flip);
      }
    }
  }
  if (curb.count === offset) return;
  const idx = curb.count - offset < 65536 ? new Uint16Array(curb.idx.n - first) : new Uint32Array(curb.idx.n - first);
  for (let i = 0; i < idx.length; i++) idx[i] = curb.idx.a[first + i] - offset;
  return { pos: curb.pos.a.slice(offset * 3, curb.pos.n), idx };
}

function normals(curb: Surf, start: number, flip: boolean) {
  // Cross the two surface tangents, using one-sided differences around the rim.
  const p = curb.pos.a, normal = curb.nor.a;
  for (let i = start; i < curb.count; i++) {
    const j = (i - start) % 5, a = 3 * (j ? i - 1 : i), b = 3 * (j < 4 ? i + 1 : i);
    const corner = j === 0 ? 1 : j === 4 ? -1 : 0;
    const c = 3 * (i >= start + 5 ? i - 5 + (i + 5 >= curb.count ? corner : 0) : i);
    const d = 3 * (i + 5 < curb.count ? i + 5 + (i < start + 5 ? corner : 0) : i);
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
    const u = p[d] - p[c], v = p[d + 1] - p[c + 1], w = p[d + 2] - p[c + 2];
    const X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u, k = (flip ? 127 : -127) / Math.sqrt(X * X + Y * Y + Z * Z);
    normal[i * 4] = X * k; normal[i * 4 + 1] = Y * k; normal[i * 4 + 2] = Z * k;
  }
}
