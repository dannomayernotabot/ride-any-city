import { clamp } from '../shared/geo';
import { DRIVE, type Ground, HOUSE, LAWN, type Mask, ROAD, WATER, WOOD, YARD } from './geom';
import { reserved } from './grounds';
import type { Near } from './outside';
import { type Line, type Occupied, type Props, spot, yawOf } from './streets';
import type { Terraces } from './terraces';
import { Pieces } from './ways';

type Path = Pick<Line, 'p' | 's' | 'half' | 'pathLight'>;
interface Site {
  parks: number[][][]; campus: number[][][]; dark: number[][][]; risen: Terraces[]; away: [number, number, number][];
  g: Ground; mask: Mask; posts: Near; solid: number[]; occupied: Occupied; under(x: number, z: number): boolean; playing(x: number, z: number): boolean; late: boolean;
}

function close(x: number, z: number, p: number[], i: number, r: number) {
  const u = x - p[i], v = z - p[i + 1], dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1];
  const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return (u - dx * t) ** 2 + (v - dz * t) ** 2 < r * r;
}

/** Walk the paths after the streets, trees and walls have taken their places. */
export function parkLamps(lines: Line[], props: Props, x0: number, z0: number, left: boolean, site: Site) {
  const { parks, campus, dark, risen, away, g, mask, posts, solid, occupied, under, playing } = site;
  if (!parks.length && !campus.length && !risen.length) return;
  const park = reserved(parks, true), school = reserved(campus, true), skip = reserved(dark.concat(risen.flatMap((t) => t.bases)), true), { lamps, trees } = props;
  const green = (x: number, z: number) => park(x, z) || (school(x, z) && !!(mask.at(x, z) & LAWN));
  const paths: Path[] = lines.filter((l) => !l.rank);
  for (const t of risen) paths.push(...t.paths);
  // Only index obstacles if a path actually needs lamps. A row is 16 m deep.
  const walls: number[][] = [], points: number[][] = [];
  let pieces: Pieces | undefined;
  function keep(x: number, z: number, r: number) {
    for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++) (points[j] ??= []).push(x, z, r * r);
  }
  function index() {
    for (let i = 0; i < solid.length; i += 4) {
      const a = solid[i + 1], b = solid[i + 3], end = Math.floor((Math.max(a, b) + 0.7) / 16);
      for (let j = Math.floor((Math.min(a, b) - 0.7) / 16); j <= end; j++) (walls[j] ??= []).push(i);
    }
    // Small trees have no collision post.
    for (let i = 0; i < trees.length; i += 6) keep(trees[i] - x0, trees[i + 2] - z0, 1.25);
    for (let i = 0; i < lamps.length; i += 5) keep(lamps[i] - x0, lamps[i + 2] - z0, 9);
    return new Pieces(paths, 8, 24);
  }
  function free(x: number, z: number) {
    // Leave room for a lamp just across the tile boundary.
    if (Math.min(x, z, g.size - x, g.size - z) < 9 || under(x, z) || playing(x, z) || skip(x, z) || posts.hit(x, z, 1.2)) return false;
    if (away.some(([u, v, r]) => (x + x0 - u) ** 2 + (z + z0 - v) ** 2 < (r + 1) ** 2)) return false;
    const c = (pieces ??= index()).at(x, z), row = Math.floor(z / 16), p = points[row] ?? [];
    for (let i = 0; i < p.length; i += 3) if ((p[i] - x) ** 2 + (p[i + 1] - z) ** 2 < p[i + 2]) return false;
    for (let i = 0; i < c.length; i += 2) { const l = paths[c[i]]; if (close(x, z, l.p, c[i + 1], l.half + 0.35)) return false; }
    for (const i of walls[row] ?? []) if (close(x, z, solid, i, 0.7)) return false;
    return true;
  }
  function along(l: Path, terrace?: Terraces) {
    const len = l.s[l.s.length - 1];
    let side = left ? -1 : 1;
    for (let s = 12; s < len - 5; s += 26) {
      const mid = spot(l, s);
      if (!terrace && (!green(mid.x, mid.z) || skip(mid.x, mid.z) || occupied(mid.x, mid.z, 8))) continue;
      // Slide past a trunk or a crossing before trying the other side.
      next: for (const sign of [side, -side]) for (const d of [0, 2, -2]) {
        const { x, z, dx, dz } = spot(l, s + d, sign * (l.half + 0.9)), m = mask.at(x, z);
        if (m & (HOUSE | WATER | YARD | DRIVE)) continue;
        if (!terrace && (!green(x, z) || m & ROAD || (m & WOOD && l.pathLight !== 'lit') || risen.some((t) => t.top(x, z) > -Infinity))) continue;
        const ground = g.height(x, z), y = Math.max(ground, terrace?.top(x, z) ?? -Infinity);
        if (y < ground + 3 && occupied(x, z, 1, 1)) continue;
        if (terrace && Math.abs(y - Math.max(g.height(mid.x, mid.z), terrace.top(mid.x, mid.z))) > 0.7) continue;
        if (!free(x, z)) continue;
        keep(x, z, 9);
        lamps.push(x + x0, y, z + z0, yawOf(dz * sign, -dx * sign), 2);
        // Posts know no height. On a bridge this one would stand in the way of the street below.
        if (y < ground + 3 || !occupied(x, z, 1, 1)) props.posts.push(x + x0, z + z0, 0.12, 3.8);
        // A survey that arrives later must plant its trees clear of this post.
        if (site.late) mask.disc(x, z, 1.8, HOUSE);
        side = -sign;
        break next;
      }
    }
  }
  for (const t of risen) for (const l of t.paths) along(l, t);
  for (const l of lines) if (l.pathLight) along(l);
}
