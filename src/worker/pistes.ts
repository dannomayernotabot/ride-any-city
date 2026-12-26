import { clamp, mix, originAt, smooth, toLatLon, toLocal, type Origin } from '../shared/geo';
import type { Stop } from '../places';
import { LAWN, Mask, WOOD } from './geom';
import { inRing } from './rings';
import { pull, unreadable } from './pull';

interface Survey {
  at: [number, number];
  hills: { name: string; ring: number[] }[];
  runs: { name: string; zone: number; kind: 'run' | 'nordic' | 'jump' | 'track' | 'park'; grade: number; area: boolean; gladed?: boolean; line: number[] }[];
}
export async function load(slug: string, origin: Origin) {
  const url = import.meta.env.BASE_URL + slug + '/pistes.bin';
  const { body } = await pull({ url, ms: 15000 });
  if (!body) { unreadable(url); throw Error('Missing ski survey'); }
  const data = await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  return new Pistes(data, origin);
}

const grades = ['', 'Novice', 'Easy', 'Intermediate', 'Advanced', 'Expert'];
const types = { run: 'run', nordic: 'Nordic trail', jump: 'Ski jump', track: 'Cat track', park: 'Terrain park' };
interface Box { left: number; top: number; right: number; bottom: number }
interface Run extends Box {
  name: string; detail: string; grade: number; kind: keyof typeof types; area: boolean; gladed?: boolean;
  p: number[]; widths: number[];
}
const near = (r: Box, x: number, z: number, w = 0, h = 0) => r.left <= x + w && r.right >= x && r.top <= z + h && r.bottom >= z;

/** Face skiers coming to the fork. Look far enough down each arm to see where it turns. */
function forks(runs: Run[]) {
  const trails = runs.filter(r => r.kind === 'run' && !r.area && r.name && r.grade);
  const groups: { x: number; z: number; arms: { name: string; grade: number; dx: number; dz: number }[] }[] = [];
  function arm({ p, grade, name }: Run, start: number) {
    const x = p[start], z = p[start+1];
    let group = groups.find(g => Math.hypot(x-g.x, z-g.z) < 16);
    if (!group) groups.push(group = { x, z, arms: [] });
    if (group.arms.some(a => a.name === name)) return;
    let i = start+2;
    while (i+2 < p.length && Math.hypot(p[i]-x, p[i+1]-z) < 26) i += 2;
    const dx = p[i]-x, dz = p[i+1]-z, d = Math.hypot(dx,dz);
    if (d) group.arms.push({ name, grade, dx: dx/d, dz: dz/d });
  }
  // A branch can start at an interior vertex of an uninterrupted run. Only
  // count shared vertices, never a nearby parallel trail or an incoming end.
  const starts = new Set(trails.map(({ p }) => p[0]+','+p[1]));
  for (const r of trails) {
    arm(r, 0);
    for (let i = 2; i+2 < r.p.length; i += 2)
      if (starts.has(r.p[i]+','+r.p[i+1])) arm(r, i);
  }
  return groups.filter(g => g.arms.length > 1).map(({ x, z, arms }) => {
    let a = 0, b = 0;
    for (const { dx, dz } of arms) { a -= dx; b -= dz; }
    if (Math.hypot(a,b) < .2) { a = -arms[0].dx; b = -arms[0].dz; }
    const d = Math.hypot(a,b), nx = a/d, nz = b/d;
    const boards = arms.map(({ name, grade, dx, dz }) => {
      const side = nz*dx - nx*dz;
      return { name, grade, side };
    }).sort((a,b) => a.side-b.side);
    // Seven metres into the fork, leave room for the whole board beside the outer turn.
    const side = boards[boards.length-1].side, out = clamp(3.5 + 7*side / Math.sqrt(Math.max(.01, 1-side*side)), 6, 10);
    return { x: x - 7*nx + out*nz, z: z - 7*nz - out*nx, nx, nz, boards };
  });
}

export class Pistes {
  runs: Run[] = [];
  private hills: (Box & { ring: number[] })[];
  stops: Stop[] = [];
  constructor(data: Survey, origin: Origin) {
    const [x, z] = toLocal(origin, ...data.at), k = origin.scale / originAt(...data.at).scale / 10;
    this.hills = data.hills.map(h => {
      const ring = h.ring.map((v, i) => (i % 2 ? z : x) + k * v);
      const xs = ring.filter((_,i) => !(i%2)), zs = ring.filter((_,i) => i%2);
      return { ring, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...zs), bottom: Math.max(...zs) };
    });
    const places = new Map<string, { length: number; stop: Stop }>();
    for (const { line, area, gladed, name, grade, kind, zone } of data.runs) {
      const p: number[] = [], widths: number[] = [];
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, length = 0;
      for (let i = 0; i < line.length; i += 3) {
        const a = x + line[i] * k, b = z + line[i + 1] * k, r = line[i + 2] * k;
        if (i) length += Math.hypot(a - p[p.length - 2], b - p[p.length - 1]);
        p.push(a, b); widths.push(r);
        left = Math.min(left, a - r); right = Math.max(right, a + r); top = Math.min(top, b - r); bottom = Math.max(bottom, b + r);
      }
      const hill = data.hills[zone].name, detail = [grades[grade], types[kind]].filter(Boolean).join(' ') + ', ' + hill;
      const run = { name, detail, grade, area, gladed, p, widths, left, right, top, bottom, kind };
      this.runs.push(run);
      // Some runs are split at each junction. Visit the longest piece, clear of the shared start.
      if (!name || length <= (places.get(name)?.length ?? 0)) continue;
      let a = p[0], b = p[1], look = 0;
      if (area) {
        a = (left + right) / 2; b = (top + bottom) / 2;
        if (!inRing(p, a, b)) { a = p[0]; b = p[1]; }
      } else {
        let until = Math.min(45, length * .33);
        for (let i = 2; i < p.length; i += 2) {
          const dx = p[i] - p[i-2], dz = p[i+1] - p[i-1], l = Math.hypot(dx, dz);
          if (l && until <= l) { a = p[i-2] + dx * until / l; b = p[i-1] + dz * until / l; look = Math.atan2(dx, -dz) * 180 / Math.PI; break; }
          until -= l;
        }
      }
      const [lat, lon] = toLatLon(origin, a, b);
      places.set(name, { length, stop: { name, lat, lon, look, up: -6, exact: true, kind: 'Viewpoint', everyday: detail } });
    }
    this.stops = [...places.values()].map(q => q.stop);
  }
  private signs?: ReturnType<typeof forks>;
  get forks() { return this.signs ??= forks(this.runs); }
  trails(x: number, z: number, size: number, mask: Mask, close: boolean) {
    const runs = this.within(x,z,size,size);
    if (runs.length) return trails(runs, x, z, size, mask, close);
  }
  signWidth(grade: number) { return grade === 5 ? 23 : 13; }
  /** A tilted square would read as a diamond. Keep the marks upright even on a bend. */
  sign(g: OffscreenCanvasRenderingContext2D, grade: number, x: number, y: number, turn: number) {
    g.save();
    g.translate(x+5, y);
    g.beginPath();
    for (let i = 0; i < (grade === 5 ? 2 : 1); i++) {
      g.save(); g.translate(10*i, 0); g.rotate(-turn);
      if (grade < 3) g.arc(0, 0, 4.5, 0, 2*Math.PI);
      else if (grade === 3) g.rect(-4.5, -4.5, 9, 9);
      else { g.moveTo(0, -6); g.lineTo(4.5, 0); g.lineTo(0, 6); g.lineTo(-4.5, 0); g.closePath(); }
      g.restore();
    }
    g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.stroke();
    g.fillStyle = grade < 3 ? '#198044' : grade === 3 ? '#1766b3' : '#161c25'; g.fill();
    g.restore();
  }
  draw(g: OffscreenCanvasRenderingContext2D, x: number, z: number, k: number, w: number, h: number) {
    if (k < .023) return;
    const paths = [new Path2D(), new Path2D()], glades = new Path2D();
    for (const { p, area, kind } of this.within(x, z, w/k, h/k)) {
      const path = area ? glades : paths[+(kind === 'run')];
      path.moveTo((p[0]-x)*k, (p[1]-z)*k);
      for (let i = 2; i < p.length; i += 2) path.lineTo((p[i]-x)*k, (p[i+1]-z)*k);
      if (area) path.closePath();
    }
    g.save();
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = '#d8eff6'; g.fill(glades); g.lineWidth = 1; g.strokeStyle = '#8ebbd1'; g.stroke(glades);
    for (const edge of [1,0]) for (const [i, path] of paths.entries()) {
      if (!i && k < .09) continue;
      g.lineWidth = Math.min(i ? 11 : 5, Math.max(i ? 1.6 : 1, k * (i ? 17 : 5))) + edge * 1.7;
      g.strokeStyle = edge ? '#80afc6' : i ? '#f5fdff' : '#cdebf9';
      g.stroke(path);
    }
    g.restore();
  }
  within(x: number, z: number, w: number, h: number) { return this.runs.filter(r => near(r, x, z, w, h)); }
  hill(x: number, z: number) { return this.hills.some(r => near(r, x, z) && inRing(r.ring, x, z)); }

  /** Space for a crown outside the snow. Stands of trees come in batches, many in one square. */
  private squares = new Map<number, Run[]>();
  room(x: number, z: number) {
    const u = Math.floor(x/128), v = Math.floor(z/128), key = u*65536+v;
    let runs = this.squares.get(key);
    if (!runs) this.squares.set(key, runs = this.within(u*128-32, v*128-32, 192, 192));
    let room = 32;
    for (const r of runs) {
      if (!near(r, x-room, z-room, 2*room, 2*room)) continue;
      const { p, widths } = r;
      if (r.area && inRing(p,x,z)) return 0;
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i]-p[i-2], dz = p[i+1]-p[i-1], a = x-p[i-2], b = z-p[i-1];
        const t = clamp((a*dx+b*dz)/(dx*dx+dz*dz || 1), 0, 1);
        const w = Math.max(widths[i/2-1], widths[i/2]);
        room = Math.min(room, Math.sqrt((a-t*dx)**2 + (b-t*dz)**2) - w);
        if (room <= 0) return 0;
      }
    }
    return room;
  }

  /** Cut at the ski boundary, even if the summer trail continues down a street in town. */
  outside(p: number[], x: number, z: number, k: number) {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      left = Math.min(left, p[i]); right = Math.max(right, p[i]);
      top = Math.min(top, p[i+1]); bottom = Math.max(bottom, p[i+1]);
    }
    const hills = this.hills.filter(h => near(h, x+k*left, z+k*top, k*(right-left), k*(bottom-top)));
    if (!hills.length) return [p];
    const parts: number[][] = [];
    let part: number[] = [];
    for (let i = 2; i < p.length; i += 2) {
      const a = p[i-2], b = p[i-1], dx = p[i]-a, dz = p[i+1]-b;
      const ts = [0, 1];
      for (const { ring: h } of hills) for (let j = 0, l = h.length-2; j < h.length; l = j, j += 2) {
        const u = h[j]-h[l], v = h[j+1]-h[l+1], d = dx*v - dz*u;
        if (!d) continue;
        const m = h[l]-x-a*k, n = h[l+1]-z-b*k, t = (m*v - n*u)/(k*d), s = (m*dz - n*dx)/d;
        if (t > 0 && t < 1 && s >= 0 && s < 1) ts.push(t);
      }
      if (ts.length > 2) ts.sort((a,b) => a-b);
      for (let j = 1; j < ts.length; j++) {
        const t = (ts[j-1] + ts[j]) / 2;
        if (this.hill(x + (a + dx*t)*k, z + (b + dz*t)*k)) { part = []; continue; }
        if (!part.length) parts.push(part = [a + dx*ts[j-1], b + dz*ts[j-1]]);
        part.push(a + dx*ts[j], b + dz*ts[j]);
      }
    }
    return parts;
  }

  /** A named piste wins over a service track or a glade it crosses. */
  at(x: number, z: number, ux = 0, uz = 0, follow = '') {
    let found: Run | undefined, best = Infinity;
    for (const r of this.runs) if (near(r, x, z)) {
      const { p, widths } = r;
      if (r.area) { if (best > 2 && inRing(p, x, z)) { found = r; best = 2; } continue; }
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i]-p[i-2], dz = p[i+1]-p[i-1], a = x-p[i-2], b = z-p[i-1];
        const t = clamp((a*dx+b*dz)/(dx*dx+dz*dz || 1), 0, 1), w = mix(widths[i/2-1], widths[i/2], t);
        const d = (a-dx*t)**2 + (b-dz*t)**2;
        const along = Math.abs(ux*dx + uz*dz) / (Math.hypot(dx,dz) || 1);
        const score = d / (w*w) - .12*along - (follow && r.name === follow ? 1.2 : 0) + (r.kind === 'track' ? 1 : 0) + (r.name ? 0 : 3);
        if (d <= w*w && score < best) { found = r; best = score; }
      }
    }
    return found;
  }

  /** Look a turn ahead. Leave the middle free, and only ease back towards the
   * run if the present heading would take the skis out towards its edge. */
  guide(run: Run, x: number, z: number, ux: number, uz: number, speed: number) {
    if (run.area || run.gladed || run.kind !== 'run') return 0;
    const { p, widths } = run, lead = 7 + speed * 1.15;
    let best = Infinity, turn = 0;
    for (let i = 2; i < p.length; i += 2) {
      const dx = p[i]-p[i-2], dz = p[i+1]-p[i-1], a = x+lead*ux-p[i-2], b = z+lead*uz-p[i-1];
      const len = dx*dx+dz*dz || 1, t = clamp((a*dx+b*dz)/len, 0, 1);
      const u = t*dx-a, v = t*dz-b, d = u*u+v*v;
      if (d >= best) continue;
      best = d;
      const w = mix(widths[i/2-1], widths[i/2], t), side = v*ux-u*uz;
      // The far end and a run crossed at right angles are not bends.
      const along = Math.abs(dx*ux+dz*uz) / Math.sqrt(len);
      const end = (i === 2 && !t) || (i === p.length-2 && t === 1);
      turn = end ? 0 : smooth(.4, .8, along) * smooth(.35*w, .83*w, Math.abs(side)) * clamp(1.4*side/lead, -.48, .48);
    }
    return turn;
  }
}

/** Rasterise the union once per tile. A metre or two per sample is enough:
 * interpolate the distance across the cut, not the individual grooming ribs. */
function trails(runs: Run[], x: number, z: number, size: number, mask: Mask, near: boolean) {
  const n = mask.n / 2, step = size / n, outline = new Mask(size, n), cut = outline.a, across = near ? new Uint16Array(n*n) : null;
  for (const { p, widths, area, gladed, grade, kind } of runs) {
    // In a glade keep individual trees between the runs, never a wall of crowns.
    if (gladed) continue;
    if (area) {
      const ring = p.map((v, i) => v - (i % 2 ? z : x));
      outline.fill([ring], 1);
      continue;
    }
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i-2]-x, az = p[i-1]-z, bx = p[i]-x, bz = p[i+1]-z;
      const a = widths[i/2-1], b = widths[i/2], pad = Math.max(a,b) + 1;
      if (Math.min(ax,bx) > size+pad || Math.max(ax,bx) < -pad || Math.min(az,bz) > size+pad || Math.max(az,bz) < -pad) continue;
      const dx = bx-ax, dz = bz-az, len = dx*dx + dz*dz || 1;
      const left = Math.max(0, Math.floor((Math.min(ax,bx)-pad)/step)), right = Math.min(n, Math.ceil((Math.max(ax,bx)+pad)/step));
      const top = Math.max(0, Math.floor((Math.min(az,bz)-pad)/step)), bottom = Math.min(n, Math.ceil((Math.max(az,bz)+pad)/step));
      for (let v = top; v < bottom; v++) for (let u = left; u < right; u++) {
        const px = (u+.5)*step-ax, pz = (v+.5)*step-az, t = clamp((px*dx+pz*dz)/len, 0, 1);
        const d = (px-t*dx)**2 + (pz-t*dz)**2, r = mix(a,b,t);
        if (d > r*r) continue;
        // At a crossing follow the nearer centre line. A service track never
        // grooms a strip across a black run, even where both use the same way.
        const o = v*n+u, priority = kind === 'track' ? 2 : 3 + Math.round(252*(1-d/(r*r)));
        if (cut[o] >= priority) continue;
        cut[o] = priority;
        if (across) across[o] = grade > 3 || kind === 'jump' ? 0 : Math.round(16384 + 512*(px*dz - pz*dx)/Math.sqrt(len));
      }
    }
  }
  // Clear the forest floor too. Keep the existing terrain, normals and collision triangles.
  for (let i = 0; i < cut.length; i++) if (cut[i]) {
    const o = (i + Math.floor(i/n)*n)*2;
    mask.a[o] &= ~(WOOD | LAWN); mask.a[o+1] &= ~(WOOD | LAWN);
    mask.a[o+mask.n] &= ~(WOOD | LAWN); mask.a[o+mask.n+1] &= ~(WOOD | LAWN);
  }
  return {
    // Take all four samples around a trunk so the edge never clips through it.
    open(a: number, b: number) {
      const u = clamp(Math.floor(a/step-.5), 0, n-2), v = clamp(Math.floor(b/step-.5), 0, n-2), i = v*n+u;
      return !!(cut[i] || cut[i+1] || cut[i+n] || cut[i+n+1]);
    },
    // Keep both bytes linear under filtering. Green 0..63 holds the old soil,
    // 88 is untracked snow, 128..255 the low seven bits of the transverse distance.
    paint(cover: Uint8Array) {
      for (let i = 0; i < cut.length; i++) {
        if (!cut[i]) { cover[2*i+1] >>= 2; continue; }
        const d = across![i];
        cover[2*i] = d >> 7;
        cover[2*i+1] = d ? 128 + (d & 127) : 88;
      }
    },
  };
}
