import type { Ground, Surf } from './geom';
import { PLAIN } from './geom';
import type { Pitch } from './pitches';
import { inRing } from './rings';
import { level } from './grounds';
import type { Raw } from './facts';

type P = [number, number, number];
/** On the building map a stadium is often a single roof, with a hole only as big as
 * the pitch. Keep its outside dimensions and leave space for the seating below it. */
export function openStands(list: Pitch[], raw: Raw[], g: Ground) {
  const bowls: Pitch[] = [];
  for (const p of list) {
    const { x, z, arena } = p;
    if (!arena || p.l < 48 || (p.game !== 'soccer' && p.game !== 'american_football')) continue;
    if (list.some(q => q !== p && (q.arena === arena || q.game === 'track' && inRing(q.ring, x, z)))) continue;
    const m = p.site;
    if (!m || m.w < p.w + 16 || m.l < p.l + 13 || m.l > 180 || Math.hypot(m.x - x, m.z - z) > 25) continue;
    if (x < m.l || z < m.l || x + m.l > g.size || z + m.l > g.size) continue;
    // Some big stands make the ground wider than it is long.
    if (Math.abs(m.ux * p.ux + m.uz * p.uz) < .707) [m.l, m.w] = [m.w, m.l];
    if (m.l < p.l + 13) continue;
    const house = raw.filter(b => !b.hidden && b.x1 - b.x0 > 60 && b.z1 - b.z0 > 60 && inRing(arena, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2));
    if (!house.length) continue;
    // A U-shaped grandstand may touch the sidelines without a vertex inside.
    const wraps = (b: Raw) => {
      const a = b.x1 - b.x0, d = b.z1 - b.z0;
      return b.hi > 7 && Math.min(a, d) > Math.min(m.l, m.w) * 1.3 && Math.max(a, d) > Math.max(m.l, m.w) * 1.3;
    };
    for (const b of house) if (wraps(b) || b.use === 'stand' || b.use === 'cover' || inRing(b.rings[0], x, z) || b.rings[0].some((v, i, r) => i % 2 && inRing(p.ring, r[i - 1], v))) {
      b.hidden = true;
      p.height = Math.max(p.height ?? 0, b.hi);
    }
    if (p.height === undefined) continue;
    // Small, separately mapped pieces of the old stand can sit on the painted end zone.
    for (const b of raw) if (!b.hidden && inRing(p.ring, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)) b.hidden = true;
    bowls.push(p);
    level(g, { look: Math.atan2(p.uz, p.ux) * 180 / Math.PI, floor: [p.l + 5, p.w + 6] }, x, z, g.height(x, z));
  }
  return bowls;
}

export function stands(bowls: Pitch[], g: Ground, roof: Surf, ink: Surf, solid: number[], lights: number[], x0: number, z0: number) {
  for (const p of bowls) {
    const { x, z, ux, uz, l, w } = p, y = g.height(x, z);
    const point = (a: number, h: number, b: number): P => [x + a * ux - b * uz, y + h, z + a * uz + b * ux];
    // The seats, lamps and goals share the sheet of painted lines.
    const face = (c: number, a: P, b: P, d: P, e: P, patch = -1) => {
      const u = b.map((v, i) => v - a[i]), v = e.map((t, i) => t - a[i]);
      const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], n = Math.hypot(nx, ny, nz) || 1;
      const surface = patch < 0 ? roof : ink;
      const put = ([x, h, z]: P, i: number, j: number) => {
        const u = patch < 0 ? x : (patch + (patch < 1024 ? 2 + 508 * i : 128)) / 2048;
        const v = patch < 0 ? z : (1538 + (patch < 1024 ? 492 * j : 128)) / 2048;
        return surface.vert(x, h, z, nx / n, ny / n, nz / n, u, v, c, PLAIN);
      };
      surface.quad(put(a, 0, 1), put(b, 1, 1), put(d, 1, 0), put(e, 0, 0));
    };
    const post = (a: number, h: number, b: number, r: number, height: number, colour: number) => {
      for (const t of [-1, 1]) face(0x990000, point(a - r, h, b - t * r), point(a + r, h, b + t * r), point(a + r, height, b + t * r), point(a - r, height, b - t * r), colour);
    };
    const soccer = p.game === 'soccer', white = 0xf6f4ef;
    for (const s of [-1, 1]) {
      const a = s * (soccer ? 52.5 : 54.864), h = soccer ? 2.5 : 3.1, width = soccer ? 3.66 : 2.82, c = soccer ? 1024 : 1280;
      if (!soccer) post(a, 0, 0, .14, h, c);
      for (const t of [-1, 1]) post(a, soccer ? 0 : h, t * width, .095, soccer ? h : 13, c);
      face(0x990000, point(a, h, -width), point(a, h, width), point(a, h + .16, width), point(a, h + .16, -width), c);
    }
    const site = p.site!, small = site.w < 83, round = site.fill < .84, high = Math.min(68, Math.max(p.height!, small ? 19 : 48));
    const dark = 0x273342, pale = 0xc8ceca, blue = round ? 0x6994aa : 0x28598c;
    // With little room behind either goal, the stands run along the touchlines only.
    const sections = small ? 24 : 64;
    const at = (j: number, k: number, h: number): P => {
      if (small) return point((j % 12 / 5.5 - 1) * (l + 5), h, (j < 12 ? -1 : 1) * (w + 5 + k * (site.w - w - 9)));
      const a = j * 2 * Math.PI / sections, u = Math.cos(a), v = Math.sin(a);
      const dx = u / Math.max(Math.abs(u), Math.abs(v), .8), dz = v / Math.max(Math.abs(u), Math.abs(v), .8);
      const r = round ? 1 : 1 / Math.max(Math.abs(u), Math.abs(v), .82);
      const q = point(dx * (l + 7) * (1 - k) + u * r * (site.l - 5) * k, h, dz * (w + 6) * (1 - k) + v * r * (site.w - 5) * k);
      q[0] += (site.x - x) * k; q[2] += (site.z - z) * k;
      return q;
    };
    for (let i = 0; i < sections; i++) {
      if (small && i % 12 === 11) continue;
      const gate = !small && i % 32 === 0;
      const band = (a: number, h: number, b: number, t: number, c: number) => face(c, at(i, a, h), at(i + 1, a, h), at(i + 1, b, t), at(i, b, t));
      const height = high * .74;
      band(1, gate ? 6 : -12, 1, high, pale);
      for (const k of [.3, .55, .8]) band(1.005, k * high, 1.005, k * high + 1.7, dark);
      if (!gate) {
        for (const k of [0, 1]) {
          const a = at(i, k, 0), b = at(i + 1, k, 0);
          solid.push(a[0], a[2], b[0], b[2]);
        }
        band(0, -4, 0, .6, dark);
      }
      const n = small ? 1 : 3;
      for (let deck = 0; deck < n; deck++) {
        if (!deck && gate) continue;
        const low = deck * .95 / n, start = 2 + deck * height / n;
        band(low, start - 1.4, low, start, dark);
        const back = low + .97 / n, top = start + height / n - 2;
        band(low, start, back, top, blue);
        face(0x590000, at(i, low, start + .04), at(i + 1, low, start + .04), at(i + 1, back, top + .04), at(i, back, top + .04), round ? 512 : 0);
      }
      band(.96, height, 1, high, dark);
      band(1, high, .16, high + 2, i % 3 ? pale : white);
      band(.16, high + 2, .16, high, dark);
      if (i % 2 === 0) {
        const [a, h, b] = at(i, .21, high - 2);
        lights.push(a + x0, h, b + z0, high * high * .6, high * 1.6, 0, 0, .87, .93, 1);
        face(0xff0000, at(i, .15, high), at(i + .94, .15, high), at(i + .94, .15, high + 1), at(i, .15, high + 1), 1024);
      }
    }
  }
}
