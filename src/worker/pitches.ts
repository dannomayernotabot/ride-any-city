import earcut from 'earcut';
import { games, type Game } from '../shared/fields';
import { tight } from './buildings';
import type { Raw } from './facts';
import { type Ground, PLAIN, Surf } from './geom';
import type { Plan } from './grand';
import { areaOf, inRing } from './rings';

export interface Plot { ring: number[]; kind: string; tag: string }
export interface Sport { x: number; z: number; tag: string; kind: string }
export interface Pitch extends Plan { game: Game; arena?: number[]; site?: Plan | null; height?: number; ring: number[] }

function sport(tag: string, p: Plan, kind: string, us: boolean, ring: number[]): Game | undefined {
  const l = 2 * p.l, w = 2 * p.w, ratio = l / w;
  if (kind === 'track') return l > 100 && l < 210 && ratio > 1.55 && ratio < 2.3 && p.fill > .76 && p.fill < .95 ? 'track' : undefined;
  const labels = tag.toLowerCase().replace(/^sport=/, '').split(/[;,]/).map(s => s.trim());
  for (const s of labels) {
    if (s === 'baseball' || s === 'softball') return 'baseball';
    if (s === 'football') return us ? 'american_football' : 'soccer';
    if (Object.hasOwn(games, s)) return s as Game;
  }
  if (tag && tag !== kind && tag !== 'multi') return;
  if (kind === 'stadium') {
    if (l >= 145 && w >= 95 && l < 370 && p.fill > .74 && ratio > 1.12 && ratio < 2.2) return us ? 'american_football' : 'soccer';
  } else if (ring.length >= 12 && w > 33 && l < 180 && ratio < 1.5 && p.fill > .59 && p.fill < .88) {
    if (home(ring, p, true)) return 'baseball';
  } else if (p.fill > .91) {
    if (us && l >= 108 && l <= 120 && w >= 48 && w <= 57) return 'american_football';
    if (l >= 90 && l <= 122 && w >= 56 && w <= 82 && ratio >= 1.3 && ratio < 1.85) return 'soccer';
    if (Math.abs(l - 24) < 1 && Math.abs(w - 11) < .8) return 'tennis';
    if (Math.abs(l - 28) < 1.4 && Math.abs(w - 15) < .9) return 'basketball';
  }
}

/** The foul lines are the two straight sides of the fan. Their meeting point is home. */
function home(r: number[], p: Plan, guess = false) {
  let best = 0, plate;
  for (let i = 0; i < r.length; i += 2) {
    const x = r[i], z = r[i + 1], a = (i + 2) % r.length, b = (i + r.length - 2) % r.length;
    const dx = r[a] - x, dz = r[a + 1] - z, ex = r[b] - x, ez = r[b + 1] - z, u = Math.hypot(dx, dz), v = Math.hypot(ex, ez);
    if (Math.min(u, v) <= best || Math.abs(dx * ex + dz * ez) > u * v * (guess ? .16 : .45)) continue;
    if (guess && (Math.min(u, v) < 1.24 * p.w || Math.abs(u - v) > .44 * p.l)) continue;
    const ax = dx / u + ex / v, az = dz / u + ez / v, n = Math.hypot(ax, az);
    if (ax * (p.x - x) + az * (p.z - z) < 0) continue;
    best = Math.min(u, v); plate = { x, z, ux: -az / n, uz: ax / n };
  }
  return plate;
}
function diamond(r: number[], p: Plan) {
  const plate = home(r, p);
  if (plate) Object.assign(p, plate);
  else {
    let far = 0, a = 0;
    for (let i = 0; i < r.length; i += 2) { const d = Math.hypot(p.x - r[i], p.z - r[i + 1]); if (d > far) { a = i; far = d; } }
    p.ux = (r[a + 1] - p.z) / far; p.uz = (p.x - r[a]) / far; p.x = r[a]; p.z = r[a + 1];
  }
  let reach = 0;
  for (let i = 0; i < r.length; i += 2) reach = Math.max(reach, (r[i] - p.x) * p.uz - (r[i + 1] - p.z) * p.ux);
  const k = Math.min(1, reach / 123);
  p.x += p.uz * k * 60; p.z -= p.ux * k * 60; p.l = k * 86; p.w = k * 72;
}

/** On street tiles the sport usually belongs to the point inside the polygon.
 * A stadium can contain several pitches, and sometimes two sports share one. */
export function pitches(plots: Plot[], sports: Sport[], us: boolean, inside: (x: number, z: number) => boolean, buildings: Raw[]) {
  const out: Pitch[] = [], grounds = plots.filter(o => o.kind === 'stadium');
  for (const { ring, tag, kind } of [...plots.filter(o => o.kind !== 'stadium'), ...grounds]) {
    if (ring.length > 1024 && kind !== 'pitch') continue;
    const edge = ring.length > 1024 ? ring.filter((_, i) => (i >> 1) % Math.ceil(ring.length / 1024) === 0) : ring;
    const p = tight(edge, Math.abs(areaOf(ring)));
    if (!p || inside(p.x, p.z) || p.w < 3) continue;
    if (kind === 'stadium') {
      if (plots.some(o => o.kind === 'pitch' && inRing(ring, o.ring[0], o.ring[1]))) continue;
      // Never guess a field under a roof. Even a hidden parent can be the only
      // outline covering the middle when the building is drawn in parts.
      const { x, z } = p;
      if (buildings.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 &&
        inRing(b.rings[0], x, z) && !b.rings.some((r, i) => i && inRing(r, x, z)))) continue;
    }
    const point = sports.filter(q => q.kind === kind && inRing(ring, q.x, q.z)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const venue = grounds.find(o => inRing(o.ring, p.x, p.z)), arena = venue?.ring;
    const hint = venue && p.l > 42 && (venue.tag || sports.find(q => q.kind === 'stadium' && inRing(venue.ring, q.x, q.z))?.tag);
    const game = sport(tag || point?.tag || (hint && hint !== 'stadium' ? hint : ''), p, kind, us, ring);
    if (!game) continue;
    if (game === 'baseball') {
      if (p.w < 10 || ring.length > 1024) continue;
      diamond(ring, p);
    } else if (game !== 'track') {
      if (p.fill < .76 && kind !== 'stadium') continue;
      const [, , , , length, width] = games[game], l = p.l, w = p.w;
      if (l < length * .21 || w < width * .21) continue;
      p.l = Math.min(length / 2, l + 1); p.w = Math.min(width / 2, w + 1);
      if (game === 'american_football' && l > 54 && w > 24) { p.l = 58; p.w = 28; }
      if (game === 'soccer' && l > 51 && w > 33) { p.l = 53.5; p.w = 35; }
    }
    const other = out.findIndex(q => q.game !== 'track' && game !== 'track' && Math.hypot(q.x - p.x, q.z - p.z) < Math.min(p.w, q.w));
    if (other >= 0) { if (!us || game !== 'american_football') continue; out.splice(other, 1); }
    out.push({ ...p, game, arena, ring, site: arena && arena.length < 1024 ? tight(arena, Math.abs(areaOf(arena))) : null });
  }
  return out;
}

export function paint(g: Ground, list: Pitch[], ink?: Surf) {
  if (!list.length) return;
  const s = ink ?? new Surf();
  for (const { x, z, ux, uz, l, w, game, arena, ring } of list) {
    const [a, b, h, v] = games[game], start = s.count;
    const quad = [[-l, -w], [l, -w], [l, w], [-l, w]].flatMap(([i, j]) => [x + ux * i - uz * j, z + uz * i + ux * j]);
    const lay = (shape: number[]) => g.drape(s, shape, arena ? 0xc00000 : 0x160000, PLAIN, game === 'track' ? .047 : .065, { x, z, dx: ux, dz: uz }, true);
    if (game === 'baseball') {
      const ids = earcut(ring);
      for (let i = 0; i < ids.length; i += 3) lay(ids.slice(i, i + 3).flatMap(j => [ring[2 * j], ring[2 * j + 1]]));
    } else lay(quad);
    for (let i = start * 2; i < s.count * 2; i += 2) {
      s.uv.a[i] = (a + h / 2 + (h / 2 - 1) * Math.max(-1, Math.min(1, s.uv.a[i] / l))) / 2048;
      s.uv.a[i + 1] = (b + v / 2 + (v / 2 - 1) * Math.max(-1, Math.min(1, s.uv.a[i + 1] / w))) / 2048;
    }
  }
  return s.mesh();
}
