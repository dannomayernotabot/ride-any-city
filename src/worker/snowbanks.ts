import { hash, mix, tint } from '../shared/geo';
import { RISE } from '../shared/types';
import { cut, type Ground, HOUSE, type Mask, PLAIN, type Surf, WATER } from './geom';
import { inside, minus, type Near, type Plan } from './kerbs';

/** Keep the whole bank behind the kerb, leaving at least 1 m for walking. */
export function plough(plan: Plan, cleared: Near[], g: Ground, mask: Mask, curb: Surf, snow: number, under: (x: number, z: number) => boolean) {
  const crumbs: number[][] = [], offset = curb.count, first = curb.idx.n, keep = [plan.roads, plan.walks, ...cleared], tile = [1, 0, 0, -1, 0, g.size, 0, 1, 0, 0, -1, g.size];
  for (const e of plan.kerbs) {
    const { ax, az, bx, bz, nx, nz, of: l } = e;
    if (!l || l.dirt || (!l.walk && l.rank < 3 && !l.measured)) continue;
    const len = Math.hypot(bx - ax, bz - az), width = l.walk ? Math.min(1.3, l.walk - 1) : 1.3;
    if ((!l.measured && len < 4) || width < .66) continue;
    const span = inside(e, tile, l.measured ? 0 : width);
    if (!span) continue;
    const dx = (bx - ax) / len, dz = (bz - az) / len, flip = dz * nx < dx * nz;
    const low = span[0] * len, high = span[1] * len;
    const left = l.measured && span[0] > 0, right = l.measured && span[1] < 1;
    let free: [number, number][] = [[low, high]];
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
    if (l.measured) for (const [, w, [u, v, end, side]] of l.measured.ways) {
      if (!l.measured.edges.includes(v)) continue;
      const [x, z] = l.measured.at(u, v);
      if (Math.abs(x * nx + z * nz - k) > .1) continue;
      // Leave room at the back of the bank too, where a drive comes in at an angle.
      const start = (x - ax) * dx + (z - az) * dz, slope = (end - u) / Math.abs(side - v);
      const back = start + width * slope * (dx * l.measured.c + dz * l.measured.s), r = .08 + w * .5 * Math.hypot(1, slope);
      free = minus(free, [Math.min(start, back) - r, Math.max(start, back) + r]);
    }
    for (const [a, b] of free) {
      if (b - a < 4 && !(left && a === low || right && b === high)) continue;
      const base = l.walk ? RISE.walk : 0, cx = ax + nx * width * .53, cz = az + nz * width * .53;
      // A broad avenue can have no raised sidewalk. Keep its banks to the built-up stretches.
      if (!l.walk && !l.measured) {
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
        const first = !!left && from === low, last = !!right && i === steps && b === high;
        if (end - from >= 4 || (first || last) && end - from > 1e-5) bank(from, end, first, last);
        from = end + step;
      }

      function bank(lo: number, hi: number, first: boolean, last: boolean) {
        const start = curb.count, road = l!.measured, heap = !first && !last && hi - lo < 5;
        const cap = hi - lo < 2 ? 0 : road ? Math.min(1.8, (hi - lo) * .4) : .75, begin = first ? lo : lo + cap, run = hi - lo - cap * (2 - +first - +last);
        const side = road && nz * road.c > nx * road.s ? 1 : -1;
        const n = road ? Math.ceil(run / .82) : heap ? 2 : Math.ceil(run / 3);
        // Slide the whole section onto the shared tile edge so both squares sample the same ground.
        const skew = (s: number) => dx && Math.min(Math.abs(ax + dx * s), Math.abs(ax + dx * s - g.size)) < 1e-6 ? -nx / dx : -nz / dz;
        const head = first ? skew(lo) : 0, tail = last ? skew(hi) : 0;
        const row = (s: number, tip: number, lift: number) => {
          const x = ax + dx * s, z = az + dz * s;
          // Carry the last lump down the nose so the short rows don't form ridges.
          const at = tip > 0 ? begin : tip < 0 ? begin + run : s;
          // Measure from the same junction even when the map runs the other way.
          const d = road ? (ax + dx * at - road.x) * road.c + (az + dz * at - road.z) * road.s : 0, seed = Math.round(d * 10);
          // Long swells carry small ones. Steep humps close together look like folded metal.
          const wave = road ? .62 * Math.sin(d * .71 + side * 2 + Math.sin(d * .23)) + .38 * Math.sin(d * 1.93 + side + Math.sin(d * 1.04)) : Math.sin(x * .53 + z * .71);
          const lump = road ? 2 * hash(seed, side) - 1 : Math.cos(z - x * 1.8);
          const h = road ? Math.min(.75, snow * (.9 + .24 * wave + .05 * lump)) : Math.min(snow * .85, .36 + .054 * wave + .033 * lump);
          const room = width - .64, edge = road ? -.14 + .08 * wave + .05 * lump : .03 + room * (.06 + .05 * lump);
          const wide = (width - edge - room * (.08 - .07 * wave)) * (1 - .24 * Math.abs(tip));
          const shear = tip || !road ? 0 : !cap ? head || tail : mix(head, tail, (s - begin) / run);
          const point = (j: number, u: number, depth: number, rgb: number) => {
            const off = edge + wide * u + (width - edge) * .12 * Math.abs(tip), along = .64 * tip * width * (u - .5) ** 2 + off * shear;
            const X = x + nx * off + dx * along, Z = z + nz * off + dz * along;
            const v = curb.vert(X, g.height(X, Z) + base + (depth && lift ? depth * lift : -.025), Z, 0, 0, 0, s, u, rgb, PLAIN);
            if (j && v >= start + 5) {
              // Run the diagonal from each corner up to the shoulder.
              if ((j === 4 && !first && v < start + 10) || (j === 1 && tip === -1)) {
                if (flip) curb.quad(v - 5, v, v - 1, v - 6);
                else curb.quad(v - 5, v - 6, v - 1, v);
              } else if (flip) curb.quad(v - 6, v - 5, v, v - 1);
              else curb.quad(v - 6, v - 1, v, v - 5);
            }
          };
          if (road) {
            // The blade cuts a dirty face. Behind the lip the snow spills into the yard.
            const grit = hash(seed, side, 2), lip = .21 + .025 * lump + .14 * Math.abs(tip);
            point(0, 0, 0, tint(0x4f473d, 0x857f78, grit));
            point(1, .065, h * (.47 + .13 * grit), tint(0x7d756a, 0xa9adb0, grit));
            point(2, lip, h, 0xcdd6df);
            point(3, .59 + .07 * lump, h * (.34 + .08 * wave), 0xd6dfe8);
            point(4, 1, 0, 0xb3b8bc);
            return;
          }
          const crest = .36 + .045 * lump;
          point(0, 0, 0, 0x787775);
          point(1, crest * .4, h * (.72 + .05 * wave), 0xa1a4a5);
          point(2, crest, h, 0xd5dce3);
          point(3, .67, h * (.62 - .07 * lump), 0xd5dce3);
          point(4, 1, 0, 0xb3b8bc);
        };
        const nose = (dir: number) => {
          for (let i = 0; i < 8; i++) {
            const t = (dir > 0 ? i : 7 - i) / 8, h = t * t * (3 - 2 * t);
            row(dir > 0 ? lo + cap * t : hi - cap * t, dir * (1 - h), h);
          }
        };
        if (!first && cap) { if (road) nose(1); else { row(lo, 1, 0); row(lo + .31, .4, .68); } }
        const crown = curb.count;
        // Keep the foot against the pavement where the street changes grade.
        const height = (s: number) => g.height(cx + dx * s, cz + dz * s);
        const lift = (s: number) => heap ? 1 - .4 * ((2 * s - lo - hi) / (hi - lo)) ** 2 : 1;
        const body = (a: number, b: number) => {
          const m = (a + b) / 2;
          if (b - a > .5 && Math.abs(height(m) - (height(a) + height(b)) / 2) > .025) {
            body(a, m); body(m, b);
          } else row(b, 0, lift(b));
        };
        row(begin, 0, first || cap ? lift(begin) : 0);
        let prev = begin;
        for (let i = 1; i <= n; i++) {
          const s = begin + run * i / n;
          if (road) row(s, 0, last || cap || i < n ? lift(s) : 0); else body(prev, s);
          prev = s;
        }
        const end = curb.count;
        if (!last && cap) { if (road) nose(-1); else { row(hi - .31, -.4, .68); row(hi, -1, 0); } }
        normals(curb, start, flip, first, last, dx, dz);
        if (road && cap) for (let i = crown + 5; i < end; i += 5) strew(i);
      }
    }
  }
  /** The plough also leaves loose chunks: many at the crest and the dirty foot, a few behind. */
  function strew(i: number) {
    const p = curb.pos.a, look = curb.nor.a;
    for (let k = 0; k < 3; k++) {
      const pick = (n: number) => hash(Math.round(p[i * 3] * 20), Math.round(p[i * 3 + 2] * 20), k * 8 + n);
      if (pick(0) > .7) continue;
      const u = pick(1), across = Math.min(3.6, 3.9 * pick(2) ** 1.3), j = Math.floor(across), v = across - j;
      // Places come in threes, directions in fours. The row before lies five points back.
      const at = (q: number, a: ArrayLike<number>, n = 3) => { const o = (i + j) * n + q; return mix(mix(a[o - 5 * n], a[o - 4 * n], v), mix(a[o], a[o + n], v), u); };
      crumbs.push([at(0, p), at(1, p), at(2, p), .022 + .045 * pick(3) ** 2, across, pick(4), pick(5), at(0, look, 4) / 127, at(1, look, 4) / 127, at(2, look, 4) / 127]);
    }
  }
  if (curb.count === offset) return;
  const idx = curb.count - offset < 65536 ? new Uint16Array(curb.idx.n - first) : new Uint32Array(curb.idx.n - first);
  for (let i = 0; i < idx.length; i++) idx[i] = curb.idx.a[first + i] - offset;
  const drifts = { pos: curb.pos.a.slice(offset * 3, curb.pos.n), idx };
  // They come after the riding surface: a wheel does not feel them.
  for (const c of crumbs) chunk(curb, c);
  return drifts;
}

/** A broken lump of packed snow, half sunk in: four rough sides and a smaller top. */
function chunk(curb: Surf, [x, y, z, r, across, a, b, bx, by, bz]: number[]) {
  const ring = (k: number, top: boolean) => {
    const t = a * 6.3 + k * Math.PI / 2 + .5 * (hash(k, Math.round(a * 99)) - .5), q = r * (top ? .7 + .3 * b : 1.15 + .35 * a) * (k % 2 ? 1 : .72 + .3 * b);
    return [x + q * Math.cos(t), y + r * (top ? .3 + .4 * a + .3 * Math.sin(t) * b : -.45), z + q * Math.sin(t)];
  };
  const low = [0, 1, 2, 3].map((k) => ring(k, false)), high = [0, 1, 2, 3].map((k) => ring(k, true));
  const face = (p: number[][], rgb: number) => {
    const [A, B, C] = p, u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    // Half the light of the bank it broke from: so a lump is as white or as dirty as the snow around it, and no cut stone.
    const w = .45 / l, nx = bx + n[0] * w, ny = by + n[1] * w, nz = bz + n[2] * w, e = Math.hypot(nx, ny, nz) || 1;
    const [i, j, k, m] = p.map((q) => curb.vert(q[0], q[1], q[2], nx / e, ny / e, nz / e, q[0], q[2], rgb, PLAIN));
    curb.quad(i, j, k, m);
  };
  // At the foot of the bank they lie in the dirt of the road and are no whiter than it.
  const foot = across < 1, side = foot ? tint(0x8c867e, 0xb5b4b1, b) : tint(0xc9d2dc, 0xe0e7ee, b);
  face([high[3], high[2], high[1], high[0]], foot ? tint(0xa8a39b, 0xc6c7c7, b) : 0xdde5ed);
  for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; face([low[k], high[k], high[m], low[m]], side); }
}

function normals(curb: Surf, start: number, flip: boolean, first: boolean, last: boolean, dx: number, dz: number) {
  // Cross the two surface tangents, using one-sided differences around the rim.
  const p = curb.pos.a, normal = curb.nor.a;
  for (let i = start; i < curb.count; i++) {
    const j = (i - start) % 5, a = 3 * (j ? i - 1 : i), b = 3 * (j < 4 ? i + 1 : i);
    const corner = j === 0 ? 1 : j === 4 ? -1 : 0;
    const c = 3 * (i >= start + 5 ? i - 5 + (i + 5 >= curb.count ? corner : 0) : i);
    const d = 3 * (i + 5 < curb.count ? i + 5 + (i < start + 5 ? corner : 0) : i);
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
    // Neither square knows the next lump across the join.
    const join = first && i < start + 5 || last && i + 5 >= curb.count;
    const u = join ? dx : p[d] - p[c], v = join ? 0 : p[d + 1] - p[c + 1], w = join ? dz : p[d + 2] - p[c + 2];
    const X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u, k = (flip ? 127 : -127) / Math.sqrt(X * X + Y * Y + Z * Z);
    normal[i * 4] = X * k; normal[i * 4 + 1] = Y * k; normal[i * 4 + 2] = Z * k;
  }
}
