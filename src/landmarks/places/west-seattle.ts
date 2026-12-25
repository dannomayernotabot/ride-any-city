import * as THREE from 'three';
import { Act, dress, type Dress, type Person, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { bit } from '../../scene/wear';
import { hash } from '../../shared/geo';
import { LATE, RISE } from '../../shared/types';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, made, type Made, type P2, type P3, rect } from '../kit';

// West Seattle: the bathhouse on Alki Beach and the volleyball beside it, the boathouse, fishing pier and water taxi at Seacrest,
// and the two old corners of the Junction. Outlines from OpenStreetMap, heights from Overture Maps, looks from pictures by
// Joe Mabel, Chris Light, SounderBruce and the Seattle Municipal Archives on Wikimedia Commons.

const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1];
/** How far the sea lies below a model until the land is known. */
const LOW = -3.9;
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);
const turned = ([x, z]: P2, look: number): P2 => [x * Math.cos(look * rad) - z * Math.sin(look * rad), x * Math.sin(look * rad) + z * Math.cos(look * rad)];
const tones = new Map<number, number[]>();
const tone = (c: number) => { let t = tones.get(c); if (!t) tones.set(c, (t = new THREE.Color(c).toArray())); return t; };

/** What a point stands on: the model itself, the ground, a deck beside water, the water, or a slope between two of them. */
const OWN = 0, GROUND = 1, DECK = 2, SEA = 3, SLOPE = 4;
/** A spot in the open water of Seacrest, and how high the floats there lie above it. */
const BAY: P2 = [38.5, -34.5], FLOAT = 0.62;
type Level = (x: number, z: number, kind: number) => number;
/** A window or a door in a wall: from, to, foot, top. */
type Hole = [number, number, number, number];
interface Feet { y: Float32Array; on: number[]; spots: [number, number, number][]; rise: number[]; slope?: (x: number, z: number, level: Level) => number }

/** Walls, beams and roofs out of single faces, all in one piece. Every point knows what it stands on. */
class Work {
  private p: number[] = []; private c: number[] = []; private uv: number[] = []; private on: number[] = [];
  private spots: [number, number, number][] = [[0, 0, OWN]]; private keys = new Map<number, number>(); private now = 0; private loose = 0;
  private x = 0; private y = 0; private z = 0; private u = 1; private v = 0;
  /** Where the light of what follows comes from in the sheet of names: 0.5 a lamp, 0.9 a softer lit box. */
  light = 0.5;
  /** For walls with a picture that repeats: how many metres it is wide and high, and the height where it begins. */
  tile?: [number, number, number];
  /** What one sees through the glass of this piece at night. */
  rooms?: Work;
  slope?: Feet['slope'];
  /** Everything turned round, for a model whose front looks south but whose numbers are those of the map. */
  round_ = false;
  /** A frame of its own, whose -z looks to a bearing. For whoever stands before it, +x is on the left. */
  at(x = 0, z = 0, look = 0, y = 0) { if (this.round_) { x = -x; z = -z; look += 180; } this.x = x; this.y = y; this.z = z; this.u = Math.cos(look * rad); this.v = Math.sin(look * rad); return this; }
  /** What follows stands level on one spot of the frame. */
  stand(kind = GROUND, x = 0, z = 0) { this.loose = 0; this.now = kind ? this.spot(this.x + x * this.u - z * this.v, this.z + x * this.v + z * this.u, kind) : 0; return this; }
  /** What follows floats. The map knows the height of a walkway where it has one, and not that of the water under it. So all floats ask at one spot in the open. */
  afloat(x = 0, z = 0, look = 0) { this.at(x, z, look, FLOAT); this.loose = 0; this.now = this.spot(BAY[0], BAY[1], SEA); return this; }
  /** What follows lies on the ground point by point. */
  drape(kind = GROUND) { this.loose = kind; return this; }
  private spot(x: number, z: number, kind: number) { const k = ((Math.round(x * 10) + 5000) * 10000 + Math.round(z * 10) + 5000) * 8 + kind; let i = this.keys.get(k); if (i === undefined) { i = this.spots.push([x, z, kind]) - 1; this.keys.set(k, i); } return i; }
  private put(q: P3, t: number[], u = this.light, v = 0) {
    if (this.tile) { u = (q[0] + q[2]) / this.tile[0]; v = (q[1] - this.tile[2]) / this.tile[1]; }
    const x = this.x + q[0] * this.u - q[2] * this.v, z = this.z + q[0] * this.v + q[2] * this.u;
    this.p.push(x, this.y + q[1], z); this.c.push(t[0], t[1], t[2]); this.uv.push(u, v); this.on.push(this.loose ? this.spot(x, z, this.loose) : this.now);
  }
  face(c: number, ...q: P3[]) { const t = tone(c); for (let i = 2; i < q.length; i++) { this.put(q[0], t); this.put(q[i - 1], t); this.put(q[i], t); } return this; }
  /** Its foot at y, its middle at x, z. */
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const a = x - w / 2, b = x + w / 2, l = y + h, f = z - d / 2, k = z + d / 2;
    this.face(c, [a, y, f], [a, l, f], [b, l, f], [b, y, f]).face(c, [a, y, k], [b, y, k], [b, l, k], [a, l, k]).face(c, [a, y, f], [a, y, k], [a, l, k], [a, l, f]);
    return this.face(c, [b, y, f], [b, l, f], [b, l, k], [b, y, k]).face(c, [a, l, f], [a, l, k], [b, l, k], [b, l, f]).face(c, [a, y, f], [b, y, f], [b, y, k], [a, y, k]);
  }
  /** A square beam between two points, w wide and h high. Thin ones have no ends. */
  bar(c: number, a: P3, b: P3, w: number, h = w) {
    let [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    // s points to the side and t upwards from the beam.
    const up = Math.abs(y) > 0.95, m = up ? 1 : Math.hypot(x, z), sx = up ? 0 : -z / m, sz = up ? 1 : x / m, tx = y * sz, ty = z * sx - x * sz, tz = -y * sx;
    const q = (p: P3, i: number, j: number): P3 => [p[0] + sx * i * w / 2 + tx * j * h / 2, p[1] + ty * j * h / 2, p[2] + sz * i * w / 2 + tz * j * h / 2];
    const e = [q(a, -1, -1), q(a, 1, -1), q(a, 1, 1), q(a, -1, 1)], f = [q(b, -1, -1), q(b, 1, -1), q(b, 1, 1), q(b, -1, 1)];
    for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; this.face(c, e[i], e[k], f[k], f[i]); }
    return w > 0.09 ? this.face(c, ...e).face(c, ...f) : this;
  }
  /** A log: a pipe with light wood at both ends. */
  log(c: number, a: P3, b: P3, r: number, s: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e = (p: P3, k: number): P3 => [p[0] + (b[0] - a[0]) / l * k, p[1] + (b[1] - a[1]) / l * k, p[2] + (b[2] - a[2]) / l * k];
    return this.pipe(c, a, b, r, s, 9).pipe(0xc4b9a4, a, e(a, -0.012), r, 0, 9).pipe(0xc4b9a4, b, e(b, 0.012), s, 0, 9);
  }
  /** A round beam, without ends. */
  pipe(c: number, a: P3, b: P3, r: number, s = r, n = 6) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    const q = (p: P3, k: number, o: number): P3 => { const m = Math.cos(k / n * tau) * o, l = Math.sin(k / n * tau) * o; return [p[0] + u.x * m + v.x * l, p[1] + u.y * m + v.y * l, p[2] + u.z * m + v.z * l]; };
    for (let k = 0; k < n; k++) this.face(c, q(a, k, r), q(a, k + 1, r), q(b, k + 1, s), q(b, k, s));
    return this;
  }
  /** What a lathe makes: pairs of radius and height. */
  round(c: number, line: P2[], x = 0, z = 0, n = 10) {
    const q = ([r, y]: P2, k: number): P3 => [x + Math.cos(k / n * tau) * r, y, z + Math.sin(k / n * tau) * r];
    for (let i = 1; i < line.length; i++) for (let k = 0; k < n; k++) this.face(c, q(line[i - 1], k), q(line[i - 1], k + 1), q(line[i], k + 1), q(line[i], k));
    return this;
  }
  /** A body over an outline, that may end in another outline of as many points. */
  prism(c: number, ring: P2[], y0: number, y1: number, top = ring, lid = c) {
    ring.forEach(([x, z], i) => { const j = (i + 1) % ring.length; this.face(c, [x, y0, z], [ring[j][0], y0, ring[j][1]], [top[j][0], y1, top[j][1]], [top[i][0], y1, top[i][1]]); });
    for (const t of THREE.ShapeUtils.triangulateShape(top.map(([x, z]) => new THREE.Vector2(x, z)), [])) this.face(lid, ...t.map((k): P3 => [top[k][0], y1, top[k][1]]));
    return this;
  }
  /** A flat shape in the plane of the wall, d thick, its front at z. */
  plate(c: number, shape: P2[], z: number, d: number, rim = c) {
    shape.forEach(([x, y], i) => { const [a, b] = shape[(i + 1) % shape.length]; this.face(rim, [x, y, z], [a, b, z], [a, b, z + d], [x, y, z + d]); });
    for (const t of THREE.ShapeUtils.triangulateShape(shape.map(([x, y]) => new THREE.Vector2(x, y)), [])) for (const q of [z, z + d]) this.face(c, ...t.map((k): P3 => [shape[k][0], shape[k][1], q]));
    return this;
  }
  /** A sloping sheet, t thick. */
  sheet(c: number, q: P3[], t: number, rim = c) {
    this.face(c, ...q); const low = q.map(([x, y, z]): P3 => [x, y - t, z]); this.face(rim, ...low);
    q.forEach((a, i) => { const j = (i + 1) % q.length; this.face(rim, a, q[j], low[j], low[i]); });
    return this;
  }
  /** Boards that lie over each other, on the wall at z = 0. ends: where a row begins and ends at a height. */
  lap(c: number, y0: number, y1: number, ends: (y: number) => P2, holes: Hole[] = [], step = 0.17) {
    for (let y = y0; y < y1 - 0.02; y += step) {
      const h = Math.min(step, y1 - y), m = y + h / 2, low = ends(y), top = ends(y + h), mid = ends(m); let parts: P2[] = [mid];
      for (const [a, b, l, t] of holes) if (m > l && m < t) parts = parts.flatMap(([p, q]): P2[] => (q <= a || p >= b ? [[p, q]] : ([[p, a], [b, q]] as P2[]).filter(([e, f]) => f - e > 0.02)));
      for (const [p, q] of parts) { const a = p === mid[0], b = q === mid[1], p0 = a ? low[0] : p, q0 = b ? low[1] : q; this.face(c, [p0, y, -0.03], [q0, y, -0.03], [b ? top[1] : q, y + h, 0], [a ? top[0] : p, y + h, 0]).face(c, [p0, y, -0.03], [q0, y, -0.03], [q0, y, 0], [p0, y, 0]); }
    }
    return this;
  }
  /** A flat wall at z with holes, whose sides reach deep into it. */
  wall(c: number, x0: number, x1: number, y0: number, y1: number, holes: Hole[] = [], deep = 0.24, z = 0) {
    const cut = (a: number, b: number, i: number) => [...new Set([a, b, ...holes.flatMap((h) => [h[i], h[i + 1]])])].filter((v) => v >= a && v <= b).sort((p, q) => p - q), xs = cut(x0, x1, 0), ys = cut(y0, y1, 2);
    for (let j = 1; j < ys.length; j++) for (let i = 1; i < xs.length; i++) {
      const x = (xs[i] + xs[i - 1]) / 2, y = (ys[j] + ys[j - 1]) / 2;
      if (!holes.some(([a, b, l, t]) => x > a && x < b && y > l && y < t)) this.face(c, [xs[i - 1], ys[j - 1], z], [xs[i], ys[j - 1], z], [xs[i], ys[j], z], [xs[i - 1], ys[j], z]);
    }
    for (const [a, b, l, t] of holes) this.face(c, [a, l, z], [a, t, z], [a, t, deep], [a, l, deep]).face(c, [b, l, z], [b, t, z], [b, t, deep], [b, l, deep]).face(c, [a, t, z], [b, t, z], [b, t, deep], [a, t, deep]).face(c, [a, l, z], [b, l, z], [b, l, deep], [a, l, deep]);
    return this;
  }
  /** A picture out of the sheet of names, on the wall at x, y, z. */
  card(x: number, y: number, z: number, w: number, h: number, [u0, v0, u1, v1]: number[]) {
    const t = tone(0xffffff), q: [P3, number, number][] = [[[x + w / 2, y, z], u0, v0], [[x - w / 2, y, z], u1, v0], [[x - w / 2, y + h, z], u1, v1], [[x + w / 2, y + h, z], u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.put(q[i][0], t, q[i][1], q[i][2]);
    return this;
  }
  /** A room of the sheet of rooms, seen at night behind glass with these corners: from the left at the foot round to the left at the top, for whoever stands outside. */
  room(q: P3[], k: number) {
    const n = this.rooms; if (!n) return this;
    const a = q[0], d = (p: P3) => new THREE.Vector3(p[0] - a[0], p[1] - a[1], p[2] - a[2]), out = d(q[1]).cross(d(q[3])).normalize().multiplyScalar(0.012), t = tone(0xffffff), some = (i: number) => hash(Math.round(a[0] * 9 + this.x * 5), Math.round(a[1] * 9 + a[2] * 7 + this.z * 5), i), [u0, v0, u1, v1] = cell(some(3) < 0.55 ? { 7: 9, 3: 10 }[k] ?? k : k);
    // Every window shows another piece of the room, as wide as the window is, and half of them the other way round.
    const wide = (u1 - u0) * Math.min(0.84, d(q[1]).length() / d(q[3]).length()), l = u0 + (u1 - u0 - wide) * some(1), ends = some(2) < 0.5 ? [l, l + wide] : [l + wide, l], at = [[ends[0], v0], [ends[1], v0], [ends[1], v1], [ends[0], v1]];
    n.x = this.x; n.y = this.y; n.z = this.z; n.u = this.u; n.v = this.v; n.now = this.now ? n.spot(...this.spots[this.now]) : 0;
    for (const i of [0, 1, 2, 0, 2, 3]) n.put([q[i][0] + out.x, q[i][1] + out.y, q[i][2] + out.z], t, at[i][0], at[i][1]);
    return this;
  }
  /** Glass with a room behind it, or with nothing but the dark. */
  glaze(c: number, q: P3[], k = 0) { return this.face(c, ...q).room(q, k); }
  pane([a, b, l, t]: Hole, z: number, k = 0, c = 0x53605f) { return this.glaze(c, [[b, l, z], [a, l, z], [a, t, z], [b, t, z]], k); }
  private geometry(pictured: boolean) {
    const still: Level = (_x, _z, kind) => (kind === SEA ? LOW : 0), g = new THREE.BufferGeometry(), rise = this.spots.map(([x, z, kind]) => (kind === SLOPE ? this.slope!(x, z, still) : still(x, z, kind))), y = new Float32Array(this.p.length / 3);
    for (let i = 0; i < y.length; i++) { y[i] = this.p[i * 3 + 1]; this.p[i * 3 + 1] += rise[this.on[i]]; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (pictured) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals(); return { g, feet: { y, on: this.on, spots: this.spots, rise, slope: this.slope } satisfies Feet };
  }
  of(what: Made) { const { g, feet } = this.geometry(false), m = made([g], what); m.userData.feet = feet; return m; }
  lit(map: THREE.Texture) {
    const { g, feet } = this.geometry(true), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, roughness: 0.55, side: THREE.DoubleSide, vertexColors: true, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 }));
    m.userData.feet = feet; m.name = 'glow'; return m;
  }
  /** Walls with a picture of bricks or shingles. */
  skin(map: THREE.Texture) { const m = this.lit(map); m.material.roughness = 0.88; m.material.emissive.set(0xffc98a); m.castShadow = m.receiveShadow = true; m.name = 'skin'; return m; }
  night() { const m = this.lit(rooms()); m.visible = false; m.name = 'rooms'; return m; }
}

type Land = (x: number, z: number) => number | null;
const ring = (r: number): P2[] => (r ? [0, 1, 2, 3, 4, 5, 6, 7].map((k): P2 => [r * Math.cos(k * pi / 4), r * Math.sin(k * pi / 4)]) : [[0, 0]]), HERE = ring(0), NEAR = ring(1.8), FAR = ring(3.4);
/** Sets everything on what it stands on. The map knows water only in squares of three metres, so where a deck finds water it takes the height of the dry deck around it. */
function settle(o: THREE.Object3D, land: Land, look: number) {
  const read = (x: number, z: number) => { const [a, b] = turned([x, z], look); return land(o.position.x + a, o.position.z + b); }, known = new Map<string, number>();
  const level = ([x, z, kind]: [number, number, number], was: number) => {
    if (kind === OWN) return 0;
    const all = (list: P2[]) => list.map(([a, b]) => read(x + a, z + b)).filter((v): v is number => v !== null).map((v) => v - o.position.y);
    if (kind === SEA) { const y = all(NEAR); return y.length ? Math.min(...y) : was; }
    for (const list of kind === DECK ? [HERE, NEAR, FAR] : [HERE]) { const y = Math.max(...all(list)); if (y > (kind === DECK ? LOW * 0.65 : -Infinity)) return y; }
    return was;
  };
  const once: Level = (x, z, kind) => { const k = `${x} ${z} ${kind}`; let y = known.get(k); if (y === undefined) known.set(k, (y = level([x, z, kind], kind === SEA ? LOW : 0))); return y; };
  o.traverse((m) => {
    const f = m.userData.feet as Feet | undefined; if (!f) return;
    const rise = f.spots.map((s, i) => (s[2] === SLOPE ? f.slope!(s[0], s[1], once) : level(s, f.rise[i]))); if (rise.every((v, i) => Math.abs(v - f.rise[i]) < 0.005)) return;
    const g = (m as THREE.Mesh).geometry, p = g.attributes.position; f.rise = rise;
    for (let i = 0; i < p.count; i++) p.setY(i, f.y[i] + rise[f.on[i]]);
    p.needsUpdate = true; g.boundingBox = null; g.computeBoundingSphere();
  });
  return { read, level };
}

/** A name on a wall: the words, their colour, the height of the letters, and the frame and spot they stand in. */
interface Word { text: string; ink: string; high: number; at: [number, number, number?, number?]; x?: number; y: number; z: number; foot?: number; bold?: boolean }
/** Plain names and all lamps of a place in one mesh that glows at night. The last line of the sheet is the colour of the lamps. */
function glowing(lamps: Work, warm: string, words: Word[]) {
  const k = document.createElement('canvas'), H = 96, g = k.getContext('2d')!, font = (bold?: boolean) => { g.font = bold ? 'bold 72px "Helvetica Neue", Arial, sans-serif' : 'bold 72px Georgia, "Times New Roman", serif'; };
  // As many words in a line as there is room for. The same word is written once.
  const at = new Map<string, [number, number, number]>(), key = (q: Word) => `${q.text}|${q.ink}|${!!q.bold}`; let from = 0, line = 0;
  for (const q of words) if (!at.has(key(q))) { font(q.bold); const w = Math.min(1010, g.measureText(q.text).width + 10); if (from + w > 1024) { from = 0; line++; } at.set(key(q), [from, line, w]); from += w + 6; }
  const n = line + 2; k.width = 1024; k.height = H * n; g.fillStyle = warm; g.fillRect(0, H * n - H, 1024, H); g.fillStyle = '#d8cfae'; g.fillRect(768, H * n - H, 256, H); g.textBaseline = 'middle';
  for (const q of words) { const [x, i] = at.get(key(q))!; font(q.bold); g.fillStyle = q.ink; g.fillText(q.text, x + 5, H * i + 50, 1000); }
  for (const q of words) { const [x, i, w] = at.get(key(q))!, h = q.high / 0.54; lamps.at(...q.at).stand(q.foot ?? OWN).card(q.x ?? 0, q.y - h * 0.105, q.z, w / H * h, h * 0.75, [x / 1024, 1 - (i + 0.875) / n, (x + w) / 1024, 1 - (i + 0.125) / n]); }
  const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return lamps.lit(map);
}
/** Pictures that are drawn once: for walls, where they repeat, for rooms and for fire. */
const drawn = new Map<string, THREE.CanvasTexture>();
function picture(name: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, tiled = false) {
  let t = drawn.get(name); if (t) return t;
  const k = document.createElement('canvas'); k.width = w; k.height = h; draw(k.getContext('2d')!);
  t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (tiled) t.wrapS = t.wrapT = THREE.RepeatWrapping; drawn.set(name, t); return t;
}
const grey_ = (v: number) => `rgb(${v * 255 | 0},${v * 252 | 0},${v * 247 | 0})`;
/** Smooth bricks with thin joints, 1.6 metres wide and 1.09 high. */
const BRICK: [number, number, number] = [1.6, 1.09, 0];
const bricks = () => picture('bricks', 512, 512, (g) => { g.fillStyle = grey_(0.68); g.fillRect(0, 0, 512, 512); for (let j = 0; j < 16; j++) for (let i = 0; i < 9; i++) { g.fillStyle = grey_(0.93 + 0.07 * hash(i % 8, j)); g.fillRect(i * 64 - (j % 2) * 32 + 2, j * 32 + 2, 61, 28); } }, true);
/** Small shingles in rows of 15 centimetres, each 12 to 20 wide, 2.4 metres in all. */
const ROW = 0.15, SHINGLES: [number, number, number] = [2.4, 2.4, 0.95];
const shingles = () => picture('shingles', 512, 512, (g) => {
  for (let j = 0; j < 16; j++) { const wide = Array.from({ length: 15 }, (_, i) => 26 + 17 * hash(i, j, 3)), all = wide.reduce((a, b) => a + b); let x = 40 * hash(j, 9) - 40; wide.push(...wide.slice(0, 2)); wide.forEach((v, i) => { const s = v / all * 512; g.fillStyle = grey_(0.9 + 0.1 * hash(i % 15, j)); g.fillRect(x, j * 32, s, 32); g.fillStyle = grey_(0.5); g.fillRect(x, j * 32, 2, 32); x += s; }); g.fillStyle = 'rgba(40,34,32,.4)'; g.fillRect(0, j * 32 + 30, 512, 2); }
}, true);
/** Rooms as one sees them from the street at night, bright above and darker towards the floor: 1 and 2 flats, 3 the record shop, 4 a café, 5 a shop, 6 the boat, 7 a hall, 8 only light. 0 is a dark window. */
const cell = (k: number) => { const x = (k % 4) / 4, y = 1 - Math.floor(k / 4) / 3; return [x + 0.003, y - 0.33, x + 0.247, y - 0.004]; };
const rooms = () => picture('rooms', 1024, 768, (g) => {
  const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, fade = (...c: string[]) => { const f = g.createLinearGradient(0, 0, 0, 256); c.forEach((q, i) => f.addColorStop(i / (c.length - 1), q)); g.fillStyle = f; g.fillRect(0, 0, 256, 256); };
  const lamp = (x: number, y: number, r: number) => { const f = g.createRadialGradient(x, y, 1, x, y, r); f.addColorStop(0, 'rgba(255,250,228,1)'); f.addColorStop(0.18, 'rgba(255,232,176,.8)'); f.addColorStop(1, 'rgba(255,205,130,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); }, hung = (x: number, y: number) => { box('#2a1c12', x - 1, 0, 2, y); lamp(x, y, 46); };
  const someone = (x: number, h: number) => { g.fillStyle = '#1e1410'; g.beginPath(); g.arc(x, 256 - h, 11, 0, tau); g.fill(); g.beginPath(); g.roundRect(x - 20, 256 - h + 13, 40, h, 14); g.fill(); };
  const view: ((empty?: boolean) => void)[] = [
    () => fade('#0b0d12', '#050608'),
    () => { fade('#ffdca2', '#d99b58', '#6d4425'); lamp(186, 92, 80); box('#7c4a26', 92, 60, 54, 42); box('#e9c890', 97, 65, 44, 32); box('#2e1c12', 66, 196, 124, 60); for (const x of [0, 208]) { box('#b8743c', x, 0, 48, 256); for (let i = 0; i < 4; i++) box('#8f5529', x + 6 + i * 12, 0, 4, 256); } },
    () => { fade('#f0bd78', '#b87a42', '#50311c'); box('#f7dfb0', 0, 0, 256, 118); for (let y = 10; y < 118; y += 12) box('#dfb97e', 0, y, 256, 2); box('#8f5a30', 0, 116, 256, 5); g.fillStyle = '#241d10'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(190 + 28 * Math.cos(i * 2.4), 178 + 26 * Math.sin(i * 2.4), 17, 7, i, 0, tau); g.fill(); } box('#241d10', 176, 204, 30, 52); },
    (empty) => { fade('#ffe3ae', '#e0a460', '#4a2c18'); const inks = ['#a33a2a', '#2c4a63', '#d8b45a', '#3c5a3e', '#1f1a18', '#c9763a', '#e9dcc0', '#6d3f5c']; for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) box(inks[Math.floor(hash(i, j, 5) * 8)], 9 + i * 30.5, 22 + j * 31, 25, 25); for (const x of [44, 128, 212]) hung(x, 12); for (const x of [8, 92, 176]) { box('#2b1a10', x, 178, 74, 78); for (let i = 0; i < 12; i++) box(inks[Math.floor(hash(i, x, 6) * 8)], x + 3 + i * 5.8, 160 + 5 * hash(i, x), 4, 20); } if (!empty) someone(120, 116); },
    () => { fade('#ffdda0', '#cf8f4e', '#3f2616'); box('#1c1a17', 74, 56, 108, 58); for (let i = 0; i < 5; i++) box('#c9bfa6', 82, 64 + i * 10, 40 + 48 * hash(i, 12), 3); for (const x of [40, 128, 216]) hung(x, 36); for (let i = 0; i < 13; i++) box(['#3b4a30', '#7a4a24', '#5a2f22'][i % 3], 192 + (i % 6) * 10, i < 6 ? 78 : 112, 6, 20); box('#4b2d19', 188, 98, 64, 3); box('#4b2d19', 188, 132, 64, 3); box('#2a190f', 0, 176, 256, 80); box('#6b4123', 0, 172, 256, 6); someone(56, 132); someone(150, 120); },
    () => { fade('#ffe6b8', '#dda565', '#4d301b'); for (const y of [88, 134, 180]) { for (let i = 0; i < 15; i++) { const h = 14 + 22 * hash(i, y); box(['#5b3a26', '#8a3b2a', '#30485a', '#b98b4c', '#3f4f38', '#d9c49a'][Math.floor(hash(i, y, 2) * 6)], 10 + i * 16, y - h, 11, h); } box('#43291a', 4, y, 248, 4); } lamp(70, 10, 60); lamp(186, 10, 60); box('#2a1a10', 60, 212, 136, 44); },
    () => { fade('#fff1d2', '#cdb48c', '#40362c'); box('#fffaf0', 16, 8, 224, 9); for (let i = 0; i < 5; i++) { box('#24405a', 6 + i * 51, 132, 40, 124); box('#33557a', 10 + i * 51, 138, 32, 40); } box('#c9c6bb', 126, 0, 4, 256); },
    (empty) => { fade('#ffdfa8', '#d49a58', '#472c19'); for (const x of [0, 84, 168, 252]) box('#8a5a32', x, 0, 4, 60); box('#6d4527', 0, 58, 256, 4); hung(66, 58); hung(190, 58); box('#efe3c8', 100, 82, 56, 40); box('#5a3a22', 100, 82, 56, 3); for (const x of [18, 150]) { box('#2b1b10', x, 186, 88, 7); box('#2b1b10', x + 6, 190, 5, 66); box('#2b1b10', x + 76, 190, 5, 66); } if (!empty) someone(120, 118); },
    () => fade('#ffdfa6', '#e6ab66', '#a86f3c'),
  ];
  // The hall and the record shop once more, with nobody in them.
  view.push(() => view[7](true), () => view[3](true)); view.forEach((draw, k) => { g.save(); g.translate((k % 4) * 256, Math.floor(k / 4) * 256); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); draw(); g.restore(); });
});
/** Every other flat is at home. */
const flat = (n: number) => (hash(Math.round(n * 10), 77) > 0.48 ? 1 + Math.round(hash(Math.round(n * 10), 78)) : 0);
/** Lamps, lit names and rooms at night, and a little of their light on the walls. */
function evening(o: THREE.Object3D, night: number, power = 1.7, wash = 0.13) {
  o.traverse((m) => {
    const a = (m as THREE.Mesh).material as THREE.MeshStandardMaterial;
    if (m.name === 'glow') a.emissiveIntensity = 0.04 + night * power; else if (m.name === 'skin') a.emissiveIntensity = night * wash * 0.4; else if (m.name === 'rooms') { m.visible = night > 0.2; a.emissiveIntensity = night * 1.1; }
  });
  if (wash) flood(o, night, 0xffc98a, wash, 5);
}

// ---- People. They are drawn with everybody else in the city.

/** Where somebody is, the bearing they look to, what they do in turn, and how high above the ground. AFLOAT or less: on the floats, and that much higher. */
type Stay = [number, number, number, Doing[], number?];
const AFLOAT = -1;
/** Nobody in the cast has shorts. Who plays gets a bright shirt, dark trousers, and leaves bag and scarf at home. */
const sporty = (cast: Person[], i: number): Dress => { const who = [12, 8, 13, 12][i] % cast.length, d = dress(hash(i, 71), cast[who], who, 0, true); d.kit &= bit('cap'); d.ink.set([...tone([0xe9e4d8, 0xd9482f, 0x2f8fb0, 0xe6b32c][i]), 1], 0); d.ink.set([...tone([0x15171b, 0x1c2840, 0x2a2c30, 0x24262b][i]), 1], 4); return d; };
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number; y: number; seen: number }
/** play: takes over what somebody does and returns where they look. */
function folk(look: number, stays: Stay[], play?: (i: number, act: Act, time: number) => number | undefined): NonNullable<Landmark['visit']> {
  return (o, time, _night, _x, _z, world: World) => {
    o.userData.time = time; if (o.userData.world === world) return false;
    o.userData.world = world; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = []; world.bystanders.push(mine);
    mine.show = (dt, { crowd, chill }, me) => {
      mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length || !o.visible || Math.hypot(me.x - o.position.x, me.z - o.position.z) > 170) return;
      if (!all.length) stays.forEach((stay, i) => { const d = play && i < 4 ? sporty(crowd.cast, i) : unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, play ? chill * 0.4 : chill), act = new Act(hash(i, 11)); if (play || stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0, y: 0, seen: -1 }); });
      all.forEach((q, i) => {
        const [x, z, way, ways, up = 0] = q.stay, [a, b] = turned([x, z], look), X = o.position.x + a, Z = o.position.z + b, away = Math.hypot(X - me.x, Z - me.z); if (away > 120) return;
        if (q.seen !== world.version) { q.seen = world.version; q.y = up <= AFLOAT ? o.position.y + (o.userData.sea ?? LOW) + FLOAT + AFLOAT - up : world.land(X, Z) + Math.max(up, world.rise(X, Z)); }
        q.act.step(dt, 0); const turn = play?.(i, q.act, o.userData.time);
        if (turn === undefined && (q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.2; }
        q.look += Math.max(-2, Math.min(2, (q.aim - q.look) * 3)) * Math.min(dt, 0.1); if (away < 6) mine.bodies.push(X, Z, 0.26);
        // Who fishes holds the rod the way others hold an umbrella.
        crowd.put(q.dress, q.act, X, q.y, Z, ((turn ?? way) + look) * rad, away, q.look, q.act.doing === 'brolly' ? 0 : HOLDS[q.act.doing] ?? 0);
      });
    };
    return false;
  };
}

/** The frame of a window: a casing around the hole, bars at these shares of its width and height, and the glass and the room behind. */
function sash(w: Work, g: Work, [a, b, l, t]: Hole, c: number, across: number[], up: number[], o: { trim?: number; deep?: number; out?: number; bar?: number; inner?: number; room?: number } = {}) {
  const { trim = 0.13, deep = 0.12, out = 0.06, bar = 0.05, inner = c } = o, x = (a + b) / 2, y = (l + t) / 2, d = deep + out;
  if (trim) {
    for (const s of sides) w.box(c, s < 0 ? a - trim / 2 + 0.02 : b + trim / 2 - 0.02, l - trim, deep / 2 - out / 2, trim, t - l + 2 * trim, d);
    w.box(c, x, t - 0.02, deep / 2 - out / 2 - 0.01, b - a + 2 * trim, trim, d + 0.02).box(c, x, l - trim + 0.02, deep / 2 - out / 2 - 0.03, b - a + 2 * trim + 0.1, trim, d + 0.06);
  }
  for (const k of across) w.box(inner, a + (b - a) * Math.abs(k), l, deep - 0.05, k < 0 ? bar * 3 : bar, t - l, 0.09);
  for (const k of up) w.box(inner, x, l + (t - l) * Math.abs(k) - bar / 2, deep - 0.045, b - a, k < 0 ? bar * 2 : bar, 0.07);
  g.pane([a, b, l, t], deep, o.room); return y;
}
/** A rail of pipes along a line: posts, and bars at these shares of its height. */
function rail(w: Work, c: number, line: P3[], high = 1.05, step = 1.8, bars = [0.5, 1], r = 0.045) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / step)), p = (k: number, h: number): P3 => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n + h, a[2] + (b[2] - a[2]) * k / n];
    for (let k = i > 1 ? 1 : 0; k <= n; k++) w.bar(c, p(k, 0), p(k, high), r); for (const h of bars) w.bar(c, p(0, h * high), p(n, h * high), r);
  }
}
/** A gull that stands. */
function gull(w: Work, x: number, y: number, z: number, look: number, big = 1) {
  const k = big; w.at(x, z, look, y).stand(OWN);
  const a: P3 = [0, 0.2 * k, 0.2 * k], b: P3 = [0, 0.27 * k, -0.17 * k];
  w.pipe(0xf1efe8, a, b, 0.045 * k, 0.085 * k, 6).pipe(0xf1efe8, b, [0, 0.38 * k, -0.19 * k], 0.07 * k, 0.05 * k, 6).round(0xf1efe8, [[0.055 * k, 0.36 * k], [0.05 * k, 0.43 * k], [0, 0.45 * k]], 0, -0.2 * k, 6);
  w.pipe(0xd9a21f, [0, 0.4 * k, -0.24 * k], [0, 0.385 * k, -0.32 * k], 0.02 * k, 0.006, 4);
  for (const s of sides) w.face(0x9ba3a8, [s * 0.075 * k, 0.3 * k, -0.14 * k], [s * 0.09 * k, 0.2 * k, -0.04 * k], [s * 0.02 * k, 0.21 * k, 0.33 * k], [0, 0.29 * k, 0.05 * k]).bar(0xc98a63, [s * 0.03 * k, 0, 0], [s * 0.03 * k, 0.2 * k, 0], 0.014 * k);
}
// ---------------------------------------------------------------- Alki Bathhouse. Its front looks at the avenue, its back at the Sound.

const BATH = 156.8, red = 0x9a3022, pale = 0xecd8ce, block_ = 0x47423d, footing = 0x9d978d, rust = 0x402019, copper = 0xa2623a, bark = 0x342f2b, shingle = 0x84704f;
const FRONT = -6.3, BACK = 8.5, SIDE = 10, RIDGE = 1.1, EAVE = 3.05, PITCH = 0.433;
/** The ground falls by more than a metre towards the beach. So there is a level floor on both sides, and a bed with grass behind the house, inside a low wall. Both end at this line. */
const TERRACE = 9.95, WIDE = 2.3;
function bathhouse() {
  const w = new Work(), base = new Work(), c = new Work(), g = new Work(), skin = new Work(), l = new Work(), all = [w, base, c, g, skin, l], to = (x: number, z: number, look: number, y = 0) => all.forEach((q) => q.at(x, z, look, y));
  g.rooms = new Work(); skin.tile = SHINGLES; w.slope = (x, z, level) => { const t = Math.min(1, Math.max(0, (z - BACK - 0.1) / (TERRACE - BACK - 0.3))); return -0.1 * (1 - t) + (level(x, z, GROUND) + 0.45) * t; };
  const top = EAVE - 0.08, band = SHINGLES[2] + 15 * ROW, high = RIDGE - -7.1, apex = EAVE + high * PITCH;
  // Dark blocks up to the windows, and a light foot of concrete where the ground is lower.
  const plinth = (...list: P2[]) => { for (const [a, b] of list) { base.box(block_, (a + b) / 2, -0.12, 0.05, b - a, 1.02, 0.3).box(0x5c5650, (a + b) / 2, 0.86, 0.03, b - a, 0.09, 0.36); c.box(footing, (a + b) / 2, -3.2, 0.03, b - a, 3.08, 0.4); } };
  const board = (x: number, y = 0) => w.box(pale, x, y, 0, 0.12, top - y, 0.11);
  const door = (x: number, wide: number, room: number) => {
    for (const s of sides) { w.box(0x9a7a4c, x + s * (wide / 2 + 0.065), 0, 0, 0.13, 2.92, 0.13); board(x + s * (wide / 2 + 0.19)); }
    w.box(0x9a7a4c, x, 2.79, 0, wide, 0.13, 0.13).box(0x9a7a4c, x, 2.12, 0, wide, 0.1, 0.12).box(red, x, 0.02, 0.03, wide, 2.1, 0.07).box(0xc8c2b4, x + wide * 0.4, 0.98, -0.05, 0.05, 0.16, 0.08);
    g.pane([x - wide * 0.3, x + wide * 0.3, 1.05, 1.95], -0.012, room, 0x39423f).pane([x - wide / 2, x + wide / 2, 2.2, 2.8], 0.03, room); c.box(0x9d988d, x, -3.2, 0.02, wide + 0.5, 3.22, 0.5);
  };
  const gap = (x: number, wide: number): Hole => [x - wide / 2 - 0.13, x + wide / 2 + 0.13, 0, 2.92];
  const garage = (x: number, wide: number) => { const h: Hole = [x - wide / 2, x + wide / 2, 0.05, 2.5]; sash(w, g, h, 0xa8875a, [0.25, 0.5, 0.75], [0.25, 0.5, 0.75], { trim: 0.16, bar: 0.07, inner: 0xd8d5cb, room: 7 }); c.box(0x9d988d, x, -3.2, 0.02, wide, 3.24, 0.5); return h; };
  // Groups of tall windows, red outside and brown between the panes.
  const panes = (x: number, wide: number, foot: number, n: number, room = 7): Hole => { const h: Hole = [x - wide / 2, x + wide / 2, foot, 2.6]; sash(w, g, h, red, [...Array.from({ length: n - 1 }, (_, i) => -(i + 1) / n), ...Array.from({ length: n }, (_, i) => (i + 0.5) / n)], x === 2.6 || x === -3.2 ? [0.36, 0.7] : [0.62], { inner: 0x8a6a3f, trim: 0.14, room }); return h; };
  /** A wall from a to b: rows of shingles, and a closed wall behind them. */
  const wall = (a: number, b: number, holes: Hole[]) => { skin.lap(pale, SHINGLES[2], top, () => [a, b], holes, ROW); w.wall(pale, a, b, 0, top + 0.02, holes, 0.2, 0.02); };
  // The front.
  to(0, FRONT, 0); wall(-SIDE, SIDE, [panes(-7.7, 2.8, 1, 3), panes(7.7, 2.8, 1, 3, 0), panes(2.6, 2.7, 0.98, 3), panes(-3.2, 1.8, 0.98, 2), gap(-1, 1.05)]); door(-1, 1.05, 7); plinth([-SIDE - 0.1, -1.77], [-0.23, SIDE + 0.1]);
  // The sides, with roll-up doors of glass at the end by the beach. In the west the wall is dark, with doors behind low walls.
  const gable = (y: number): P2 => { const x = Math.min(7.4, (apex - 0.12 - y) / PITCH); return [-x, x]; };
  for (const s of sides) {
    to(s * SIDE, RIDGE, s * 90); const at = s * 0.9, roll = garage(s * 4.7, 3.1), holes: Hole[] = [roll, gap(at, 1)]; door(at, 1, 7);
    if (s < 0) { holes.push([4.58, 5.42, 1.15, 2.4]); sash(w, g, holes[2], red, [], [0.55], { inner: 0x8a6a3f }); wall(-7.4, 7.4, holes); plinth([-7.4, roll[0] - 0.05], [roll[1] + 0.05, at - 0.72], [at + 0.72, 7.4]); }
    else {
      wall(-0.9, 7.4, holes); w.lap(0x3d3833, 0.05, top, () => [-7.4, -0.9]).face(0x2b2724, [-7.4, 0, 0.02], [-0.9, 0, 0.02], [-0.9, top, 0.02], [-7.4, top, 0.02]); board(-0.9);
      base.box(block_, -4.1, -3.2, 0.05, 6.6, 3.25, 0.3); c.box(0x9d988d, -4.3, -3, -1, 5.9, 3.02, 1.9); plinth([-0.84, at - 0.72], [at + 0.72, roll[0] - 0.05], [roll[1] + 0.05, 7.4]);
      for (const x of [-2.7, -5.9]) { w.box(0x8f3226, x, 0.05, -0.05, 1, 2.1, 0.06).box(0x6b7072, x, 1.35, -0.085, 0.42, 0.42, 0.02); g.pane([x - 0.45, x + 0.45, 2.3, 2.72], -0.075); }
      for (const x of [-1.5, -4.25, -7.1]) base.box(block_, x, -3, -1, 0.34, 4.35, 1.9).box(0x5c5650, x, 1.35, -1, 0.42, 0.08, 1.98);
      for (const x of [-2.85, -5.65]) { for (let i = 0; i < 11; i++) w.bar(0xb9bdbd, [x - 1 + i * 0.2, 0.15, -1.9], [x - 1 + i * 0.2, 1.2, -1.9], 0.025); for (const y of [0.15, 1.2]) w.bar(0xb9bdbd, [x - 1.1, y, -1.9], [x + 1.1, y, -1.9], 0.045); }
    }
    // The level floor beside the doors, its rail, and the steps down.
    const [a, b] = s < 0 ? [-8.85, 0.2] : [-1.33, 8.85], end = s * 8.75; c.box(footing, (a + b) / 2, -3.2, -WIDE / 2 - 0.05, b - a, 3.1, WIDE).box(0xaaa498, (a + b) / 2, -0.12, -WIDE / 2 - 0.07, b - a + 0.06, 0.13, WIDE + 0.04);
    rail(w, 0x3f4a4c, [[s * 2.1, 0, -WIDE + 0.05], [end, 0, -WIDE + 0.05], [end, 0, -0.15]], 1.02, 1.6, [0.36, 0.68, 1]); for (let i = 0; i < 4; i++) c.box(0xaaa498, at, -3, -WIDE - 0.24 - i * 0.32, 1.9, 2.84 - i * 0.17, 0.33); for (const t of [0, 1.8]) rail(w, 0x3f4a4c, [[s * t, 0, -WIDE], [s * t, -0.66, -WIDE - 1.25]], 0.92, 2, [1]);
    w.box(bark, 0, top, -0.01, 14.8, band - top, 0.1).face(bark, [-7.4, top, 0.14], [7.4, top, 0.14], [0, apex - 0.1, 0.14]); skin.lap(shingle, band, apex - 0.2, gable, [[-0.45, 0.45, 4.1, 5.2]], ROW); sash(w, g, [-0.45, 0.45, 4.1, 5.2], red, [0.5], [0.5], { inner: 0x8a6a3f });
  }
  // Towards the beach: windows from end to end. Below them the bed slopes down to a wall of concrete beside the promenade.
  to(0, BACK, 180); wall(-SIDE, SIDE, [-7.4, -2.5, 2.5, 7.4].map((x, i) => panes(x, 3.2, 1, 3, i === 2 ? 0 : 7))); plinth([-SIDE - 0.1, SIDE + 0.1]);
  to(0, 0, 0); for (const s of sides) for (const z of [FRONT, BACK]) w.box(pale, s * (SIDE - 0.01), 0.9, z + (z < 0 ? 0.01 : -0.01), 0.14, top - 0.9, 0.14);
  w.box(pale, 0, top, FRONT + 0.05, 2 * SIDE, 0.34, 0.08).box(pale, 0, top, BACK - 0.05, 2 * SIDE, 0.34, 0.08);
  c.at().drape(); for (let i = 0; i < 8; i++) { const a = -10 + i * 2.5; c.bar(footing, [a, 0.1, TERRACE - 0.1], [a + 2.5, 0.1, TERRACE - 0.1], 0.2, 1).bar(0xaaa498, [a, 0.62, TERRACE - 0.1], [a + 2.5, 0.62, TERRACE - 0.1], 0.28, 0.07); w.at().drape(SLOPE).face(0x5a5a3b, [a, 0, BACK + 0.12], [a + 2.5, 0, BACK + 0.12], [a + 2.5, 0, TERRACE - 0.2], [a, 0, TERRACE - 0.2]); }
  for (let i = 0; i < 58; i++) grass(w, -9.7 + 19.4 * hash(i, 41), BACK + 0.35 + 0.8 * hash(i, 42), i, 0.4 + 0.35 * hash(i, 43), SLOPE); for (let i = 0; i < 9; i++) stone(w, -9 + i * 2.2 + hash(i, 44), BACK + 0.4 + 0.7 * hash(i, 45), i, 0.16 + 0.16 * hash(i, 46), SLOPE);
  to(0, 0, 0); for (const q of all) q.stand(OWN);
  // The roof: a long gable of ribbed metal, and a smaller one across it over the porch. The long one is cut out under it.
  const X = SIDE + 0.7, zf = -7.1, zb = RIDGE + high, roof = (z: number) => apex - Math.abs(z - RIDGE) * PITCH, P = 5.6, zp = -9.1, peak = EAVE + P * PITCH, valley = RIDGE - (apex - peak) / PITCH;
  w.sheet(rust, [[-X, roof(zb), zb], [X, roof(zb), zb], [X, apex, RIDGE], [-X, apex, RIDGE]], 0.12, bark); for (const s of sides) w.sheet(rust, [[s * X, apex, RIDGE], [0, apex, RIDGE], [0, peak, valley], [s * P, roof(zf), zf], [s * X, roof(zf), zf]], 0.12, bark);
  for (const s of sides) w.sheet(rust, [[0, peak + 0.03, zp], [0, peak + 0.03, valley], [s * P, EAVE + 0.03, zf], [s * P, EAVE + 0.03, zp]], 0.1, 0x3d2f24);
  // Flat, and hardly darker than the metal: from afar the ribs must not flicker.
  const rib = (a: P3, b: P3) => w.bar(rust - 0x0c0805, [a[0], a[1] + 0.008, a[2]], [b[0], b[1] + 0.008, b[2]], 0.05, 0.034);
  for (const x of row(41, 2 * X - 0.1)) { const z = Math.abs(x) < P ? valley - Math.abs(x) : zf; rib([x, roof(z), z], [x, apex, RIDGE]); rib([x, apex, RIDGE], [x, roof(zb), zb]); }
  for (let z = zp + 0.05; z < valley - 0.2; z += 0.6) for (const s of sides) { const x = Math.min(P, valley - z); rib([0, peak + 0.03, z], [s * x, peak + 0.03 - x * PITCH, z]); }
  w.bar(0x46251d, [-X, apex + 0.05, RIDGE], [X, apex + 0.05, RIDGE], 0.3, 0.06).bar(0x46251d, [0, peak + 0.08, zp], [0, peak + 0.08, valley], 0.3, 0.06);
  for (const s of sides) { w.bar(0x6d6a66, [0, peak + 0.05, valley], [s * P, EAVE + 0.06, zf], 0.3, 0.03); w.bar(bark, [s * X, apex - 0.08, RIDGE], [s * X, roof(zf) - 0.08, zf], 0.07, 0.3).bar(bark, [s * X, apex - 0.08, RIDGE], [s * X, roof(zb) - 0.08, zb], 0.07, 0.3); w.bar(copper, [s * P, EAVE - 0.03, zf], [s * P, EAVE - 0.03, zp], 0.14, 0.15).bar(red, [0, peak - 0.1, zp], [s * P, EAVE - 0.1, zp], 0.09, 0.26); }
  for (const s of sides) w.bar(copper, [s * P, EAVE - 0.03, zf - 0.05], [s * X, EAVE - 0.03, zf - 0.05], 0.14, 0.15); w.bar(copper, [-X, EAVE - 0.03, zb + 0.05], [X, EAVE - 0.03, zb + 0.05], 0.14, 0.15);
  for (const [x, z, zz] of [[-SIDE + 0.15, FRONT, zf], [SIDE - 0.15, FRONT, zf], [-SIDE + 0.15, BACK, zb], [SIDE - 0.15, BACK, zb]]) { const o = z + Math.sign(zz - z) * 0.22; w.pipe(copper, [x, EAVE - 0.08, zz], [x, 2.6, o], 0.045).pipe(copper, [x, 2.6, o], [x, -0.4, o], 0.045); for (const y of [0.5, 1.7]) w.box(copper, x, y, z + Math.sign(zz - z) * 0.14, 0.13, 0.05, 0.2); }
  for (const [x, z] of [[-6.5, -2.5], [6.8, -1.6], [3.9, 4.5], [-2.2, 3.6]]) w.pipe(copper, [x, roof(z) - 0.1, z], [x, roof(z) + 0.55, z], 0.09, 0.09, 8).round(copper, [[0.16, roof(z) + 0.5], [0.16, roof(z) + 0.56], [0, roof(z) + 0.68]], x, z, 8);
  // Under the porch one looks up at the rafters. Behind them the wall goes on up to the roof.
  to(0, FRONT, 0); w.box(bark, 0, top, -0.02, 9.9, band - top, 0.11).face(bark, [-4.9, top, 0.14], [4.9, top, 0.14], [0, peak - 0.1, 0.14]); skin.lap(shingle, band, peak - 0.2, (y) => { const x = Math.min(4.85, (peak - 0.14 - y) / PITCH); return [-x, x]; }, [], ROW); to(0, 0, 0);
  w.bar(0x4a382b, [0, peak - 0.18, zp + 0.1], [0, peak - 0.18, FRONT], 0.14, 0.2);
  // The porch: a red truss on piers of dark blocks.
  for (const z of [-8.55, FRONT + 0.05]) w.bar(red, [-4.85, 2.8, z], [4.85, 2.8, z], 0.24, 0.3); w.bar(red, [-2.75, 3.32, -8.55], [2.75, 3.32, -8.55], 0.12, 0.13);
  for (const s of sides) {
    base.box(block_, s * 4.3, -1.2, -8.55, 0.74, 2.35, 0.74).box(0x6a645c, s * 4.3, 1.15, -8.55, 0.86, 0.1, 0.86); w.box(red, s * 4.3, 1.25, -8.55, 0.24, 1.4, 0.24).bar(red, [s * 4.3, 2.8, -8.55], [s * 4.3, 2.8, FRONT], 0.18, 0.24);
    w.bar(red, [s * 5, EAVE + 0.12, -8.6], [0, peak - 0.32, -8.6], 0.2, 0.2).bar(red, [s * 2.75, 2.9, -8.55], [s * 2.75, EAVE + 1.02, -8.55], 0.15).bar(red, [s * 2.7, 2.95, -8.55], [s * 1.35, EAVE + 1.62, -8.55], 0.15).bar(red, [s * 2.8, EAVE + 1, -8.55], [s * 3.9, 2.95, -8.55], 0.13);
    for (const z of [-8.02, -7.46, -6.9, -6.42]) w.bar(0x4a382b, [s * 5.4, EAVE - 0.03, z], [0, peak - 0.15, z], 0.08, 0.13);
    l.box(0xffffff, s * 4.3, 2.05, -6.52, 0.16, 0.26, 0.14); w.box(bark, s * 4.3, 2.3, -6.52, 0.22, 0.05, 0.2).box(bark, s * 4.3, 2, -6.52, 0.2, 0.05, 0.18); l.box(0xffffff, s * 1.6, 3, FRONT - 0.13, 0.34, 0.12, 0.12); w.box(bark, s * 1.6, 3.12, FRONT - 0.14, 0.42, 0.04, 0.2);
  }
  const sign = (k: number): P2[] => [[-1.45, 3.12], [1.45, 3.12], [1.45, 3.85], [0.78, 4.52], [-0.78, 4.52], [-1.45, 3.85]].map(([x, y]) => [x * k, 3.8 + (y - 3.8) * k] as P2);
  w.plate(red, sign(1), -8.76, 0.1).plate(0xe9e2cf, sign(0.93), -8.8, 0.06);
  c.box(0xa09a8f, 0, -0.57, -8.3, 10.6, 0.63, 4.1).box(0xa09a8f, -1, -0.57, -11.4, 3, 0.64, 2.4);
  // Gulls along the ridge, as always.
  [-9.1, -7.7, -6.9, -4.2, -3.4, 0.6, 2.9, 5.2, 8.8].forEach((x, i) => gull(w, x, apex + 0.08, RIDGE, 150 + 200 * hash(i, 3), 1.1));
  // The sign of the park, tables on the lawn, and the telescope by the wall.
  const seen = (x: number, z: number) => turned([x, z], -BATH);
  { const [x, z] = seen(31, -6); for (const q of [w, l]) q.at(x, z, 30).stand(); for (const s of sides) w.box(0x5d4634, s * 1.12, -0.6, 0, 0.13, 2.5, 0.13); w.box(0x5d4634, 0, 1.78, 0, 2.36, 0.1, 0.12); [[0xe9e2cd, 1.34, 0.4], [0xb33a2c, 1.1, 0.23], [0xd06a26, 0.87, 0.22], [0x2d6a45, 0.64, 0.22], [0x2b4a86, 0.38, 0.25]].forEach(([c, y, h]) => w.box(c, 0, y, 0, 2.12, h, 0.08)); }
  for (const [a, b, t] of [[33.5, -24.3, 20], [44.8, -31.7, 60], [-40.4, 24.2, 10]]) { const [x, z] = seen(a, b); w.at(x, z, t).stand(); table(w); }
  { const [x, z] = seen(12.5, -27); w.at(x, z, 180).stand().round(0x5f6d70, [[0.17, 0], [0.17, 0.08], [0.06, 0.14], [0.06, 1.05]], 0, 0, 8).box(0x5f6d70, 0, 1.05, 0, 0.3, 0.32, 0.34).pipe(0x5f6d70, [0, 1.3, 0.3], [0, 1.38, -0.42], 0.09, 0.12, 8); }
  // Beach grass and stones between the path and the pavement, a bin by the gates.
  for (let i = 0; i < 30; i++) { const x = -12 + 21 * hash(i, 21); if (x > -1.6 && x < 3.6) continue; grass(w, x, -14.6 - 1.4 * hash(i, 22), i, 0.55 + 0.4 * hash(i, 23)); }
  for (let i = 0; i < 7; i++) stone(w, [-8.8, -5.2, 4.1, 5.4, 8.9, 9.8, -3.6][i], -15.8 + hash(i, 24), i, 0.28 + 0.3 * hash(i, 25));
  w.at(12.9, -3.2).stand().round(0x24423a, [[0.27, 0], [0.31, 0.1], [0.31, 0.82], [0.35, 0.84], [0.33, 0.95], [0.12, 1.04], [0, 1.05]], 0, 0, 10);
  const [sx, sz] = seen(31, -6);
  const glow = glowing(l, '#ffd9a0', [
    { text: '- ALKI -', ink: '#8f2f25', high: 0.36, at: [0, 0], y: 3.9, z: -8.83 }, { text: 'BATHHOUSE', ink: '#8f2f25', high: 0.27, at: [0, 0], y: 3.42, z: -8.83 },
    { text: 'Alki Beach Park', ink: '#2c2a26', high: 0.17, at: [sx, sz, 30], y: 1.47, z: -0.05, foot: GROUND, bold: true }, { text: 'beach   ·   art studio', ink: '#f4efe2', high: 0.1, at: [sx, sz, 30], y: 1.17, z: -0.05, foot: GROUND, bold: true },
  ]);
  return group(w.of('paint'), base.of('ashlar'), c.of('concrete'), g.of('glass'), skin.skin(shingles()), glow, g.rooms.night());
}
const PORCH: Stay[] = [[1.6, -9.9, 20, ['talk', 'standL']], [0.7, -10.6, 130, ['pockets', 'talk']], [-5.6, -10.4, 0, ['drink', 'standR']], [12.4, -9.4, 60, ['read', 'standR']]];
/** A tuft of beach grass. */
function grass(w: Work, x: number, z: number, seed: number, h: number, on = GROUND) {
  w.at(x, z, seed * 77).stand(on); for (let k = 0; k < 13; k++) { const a = k * 2.4 + seed, r = 0.2 * hash(k, seed), b = r + (0.12 + 0.4 * hash(k, seed + 40)) * h, y = h * (0.7 + 0.4 * hash(k, seed + 80)), c = Math.cos(a), s = Math.sin(a); w.face([0x7d8a52, 0x96955c, 0xb0a56c, 0x68784a][k % 4], [c * r - s * 0.022, -0.05, s * r + c * 0.022], [c * r + s * 0.022, -0.05, s * r - c * 0.022], [c * b, y, s * b]); }
}
/** A stone with six sides. */
function stone(w: Work, x: number, z: number, seed: number, r: number, on = GROUND) {
  const ring = (k: number, y: number): P3[] => Array.from({ length: 6 }, (_, i) => { const a = i * tau / 6 + seed, q = r * k * (0.8 + 0.4 * hash(i, seed)); return [Math.cos(a) * q, y * r, Math.sin(a) * q * 0.8]; }), a = ring(1, -0.3), b = ring(0.95, 0.45), c = ring(0.5, 0.85), t = [0x8b867c, 0x9c968a, 0x77736b][seed % 3];
  w.at(x, z, seed * 50).stand(on); for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; w.face(t, a[i], a[j], b[j], b[i]).face(t, b[i], b[j], c[j], c[i]); } w.face(t, ...c);
}
/** A picnic table with its benches. */
function table(w: Work, c = 0x7d6a50) {
  for (let i = 0; i < 4; i++) w.box(c, 0, 0.72, -0.3 + i * 0.2, 1.9, 0.05, 0.18);
  for (const s of sides) { w.box(c, 0, 0.42, s * 0.72, 1.9, 0.05, 0.26); for (const x of [-0.7, 0.7]) w.bar(0x5c4c39, [x, 0, s * 0.72], [x, 0.72, s * 0.22], 0.08); }
  for (const x of [-0.7, 0.7]) w.bar(0x5c4c39, [x, 0.38, -0.8], [x, 0.38, 0.8], 0.06);
}

// ---------------------------------------------------------------- The volleyball courts on the sand, and the fires beside them. x runs along the beach, the sea is at +z.
// OpenStreetMap has them in one row beside the promenade, each with its long side along the shore. The middle here is that of the second from the east.

const COURT = 147.2, COURTS = [0, 26.5, -27], POLES = [-54, -81, -109.6], BEAT = 1.4;
/** Who plays the ball, one after the other, and where they stand. The net is at x = 0. */
const TEAM: P2[] = [[-3.6, 1.7], [-1.9, -1.7], [3.7, -1.6], [1.9, 1.5]], RALLY = [0, 1, 0, 2, 3, 2];
/** The bearing from one player to the one who gets the ball next. */
const aim = (j: number) => { const [a, b] = TEAM[RALLY[j % 6]], [c, d] = TEAM[RALLY[(j + 1) % 6]]; return Math.atan2(c - a, b - d) / rad; };
const touch = (j: number): P2 => { const [x, z] = TEAM[RALLY[j % 6]], a = aim(j) * rad; return [x + Math.sin(a) * 0.52, z - Math.cos(a) * 0.52]; };
const FIRES: P2[] = [[-13.4, 14.6], [13.2, 15.4]];
/** Four pictures of the same fire. */
const flames = () => picture('flames', 512, 192, (g) => {
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) for (let i = 0; i < 8; i++) {
    const m = 64 + 128 * k, x = m + (i / 7 - 0.5) * 66, h = (62 + 112 * hash(i, k, 5)) * (1 - Math.abs(x - m) / 62), w = 8 + 9 * hash(i, k, 9), lean = (hash(i, k, 3) - 0.5) * 34, c = g.createLinearGradient(0, 190, 0, 190 - h);
    [[0, 'rgba(255,196,96,.95)'], [0.3, 'rgba(255,138,38,.75)'], [0.7, 'rgba(226,64,12,.4)'], [1, 'rgba(150,20,0,0)']].forEach(([a, q]) => c.addColorStop(a as number, q as string));
    g.fillStyle = c; g.beginPath(); g.moveTo(x - w, 190); g.bezierCurveTo(x - w * 1.4, 190 - h * 0.4, x + lean * 0.2 - w * 0.5, 190 - h * 0.6, x + lean, 190 - h); g.bezierCurveTo(x + lean * 0.4 + w * 0.6, 190 - h * 0.55, x + w * 1.4, 190 - h * 0.35, x + w, 190); g.fill();
  }
});
function courts() {
  const w = new Work(), f = new Work(), navy = 0x24365e, posts = (x: number, c: number) => { w.at(x, 0).stand(); for (const s of sides) w.pipe(c, [0, -1.1, s * 5], [0, 2.6, s * 5], 0.075, 0.07, 8).round(c, [[0.07, 2.6], [0, 2.64]], 0, s * 5, 8); };
  // The city leaves the posts. Whoever plays brings a net and lines.
  POLES.forEach((x) => posts(x, 0x9a9c98));
  COURTS.forEach((x, k) => {
    // Lines of webbing on the sand, 16 by 8 metres.
    w.at(x, 0).drape(); const line = (a: P2, b: P2) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])), along = a[1] === b[1]; for (let i = 0; i < n; i++) { const p = (j: number, s: number): P3 => [a[0] + (b[0] - a[0]) * j / n + (along ? 0 : s), 0.06, a[1] + (b[1] - a[1]) * j / n + (along ? s : 0)]; w.face(navy, p(i, -0.035), p(i + 1, -0.035), p(i + 1, 0.035), p(i, 0.035)); } };
    for (const z of [-4, 4]) line([-8, z], [8, z]); for (const u of [-8, 8]) line([u, -4], [u, 4]);
    // The net between two posts, with a white tape above and below, held by ropes. The sand falls a little towards the sea.
    posts(x, k ? 0x9a9c98 : 0xb9b8b1); for (const s of sides) {
      w.bar(0x222a3d, [0, 1.4, s * 4], [0, 2.43, s * 4], 0.05).bar(0xf2efe6, [0, 1.4, s * 4.62], [0, 2.43, s * 4.62], 0.02, 0.09);
      for (const y of [1.45, 2.4]) w.bar(0x25282b, [0, y, s * 4.6], [0, y, s * 5], 0.02); for (let i = 0; i < 4; i++) w.bar(i % 2 ? 0xf2efe6 : 0xc23b2c, [0, 2.43 + i * 0.2, s * 4], [0, 2.63 + i * 0.2, s * 4], 0.022);
      w.bar(0x25282b, [0, 2.4, s * 5], [0, -s * 0.46, s * 6.5], 0.015).box(0x6d5b45, 0, -0.15 - s * 0.46, s * 6.5, 0.08, 0.35, 0.08);
    }
    for (const y of [1.38, 2.35]) w.box(0xf2efe6, 0, y, 0, 0.03, 0.085, 9.3);
    const net = 0x3a3d40; for (let z = -4.5; z <= 4.51; z += 0.15) w.face(net, [0, 1.48, z - 0.006], [0, 1.48, z + 0.006], [0, 2.4, z + 0.006], [0, 2.4, z - 0.006]); for (let y = 1.6; y < 2.35; y += 0.15) w.face(net, [0, y - 0.006, -4.6], [0, y + 0.006, -4.6], [0, y + 0.006, 4.6], [0, y - 0.006, 4.6]);
  });
  // Bags, towels and a cooler beside the courts.
  [[-4.4, -6.2, 0x3b5e8c], [-6.4, -6.7, 0xb24a34], [5.4, -6.4, 0xd8b04a], [-23.4, -6.1, 0x4d7a5a], [30.2, -6.4, 0x9a4f7d]].forEach(([x, z, c], i) => { w.at(x, z, 40 * i).stand().box(c, 0, 0.02, 0, 0.9, 0.03, 1.7).round(0x2e3238, [[0.24, 0.05], [0.26, 0.22], [0.14, 0.38], [0, 0.4]], 0.9, 0.2, 7); });
  w.at(3.4, -6.1, 12).stand().box(0xc6402f, 0, 0, 0, 0.6, 0.32, 0.38).box(0xf0ede4, 0, 0.32, 0, 0.62, 0.09, 0.4);
  // Fire rings of concrete, with logs that the sea brought to sit on.
  for (const [i, [x, z]] of FIRES.entries()) {
    w.at(x, z).stand().round(0x8f8a80, [[0.92, -0.4], [0.92, 0.42], [0.74, 0.42], [0.74, 0.08], [0, 0.08]], 0, 0, 14).round(0x2b2826, [[0.74, 0.1], [0, 0.2]], 0, 0, 10);
    for (let k = 0; k < 5; k++) { const a = k * tau / 5 + i; w.pipe(k % 2 ? 0x3a2c22 : 0x5c4530, [Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55], [Math.cos(a + 2.7) * 0.1, 0.62, Math.sin(a + 2.7) * 0.1], 0.06, 0.05, 6); }
    for (const [a, r, len] of [[0.3, 2.3, 3.2], [2.2, 2.4, 2.6], [4.1, 2.5, 3.6]]) { const q = a + i, u = Math.cos(q) * r, v = Math.sin(q) * r, e: P2 = [-Math.sin(q) * len / 2, Math.cos(q) * len / 2]; w.at(x + u, z + v).drape().log(0xa59a88, [e[0], 0.19, e[1]], [-e[0], 0.21, -e[1]], 0.23, 0.19); }
    // Tongues on crossed sheets, no two alike.
    for (let k = 0; k < 4; k++) f.at(x, z, 45 * k + 20 * i).stand().card(0.08 * (k - 1.5), 0.16, 0, 1.25 - 0.12 * k, 1.5 - 0.17 * ((k * 2 + i) % 4), [k / 4, 0, (k + 1) / 4, 1]);
  }
  for (const [x, z, r, s] of [[-35, 16.5, 0.2, 5], [36, 17.5, 0.28, 7], [0.6, 20, 0.22, 4.4], [-62, 18, 0.25, 6]]) { w.at(x, z, x * 3).drape(); for (let k = 0; k < 4; k++) w.log(0x9d9384, [s * (k / 4 - 0.5), r * 0.8, 0], [s * (k / 4 - 0.25), r * 0.8, 0], r * (1 - k * 0.05), r * (0.95 - k * 0.05)); }
  for (let i = 0; i < 30; i++) grass(w, -40 + 82 * hash(i, 31), -10.6 + 1.1 * hash(i, 32), i, 0.5 + 0.4 * hash(i, 33));
  const b = new Work(); for (let i = 0; i < 6; i++) for (let k = 0; k < 10; k++) { const q = (n: number, m: number): P3 => { const a = n * pi / 6, c = m * tau / 10; return [Math.sin(a) * Math.cos(c) * 0.125, -Math.cos(a) * 0.125, Math.sin(a) * Math.sin(c) * 0.125]; }; b.face(k % 5 < 2 ? 0x2f5da8 : k % 5 < 4 ? 0xf3efe2 : 0xe6bb35, q(i, k), q(i, k + 1), q(i + 1, k + 1), q(i + 1, k)); }
  const ball = b.of('paint'), map = flames(), fire = f.lit(map); map.wrapS = THREE.RepeatWrapping; ball.name = 'ball'; ball.userData.y = RALLY.map(() => 0);
  fire.material = new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }) as unknown as THREE.MeshStandardMaterial; fire.name = 'fire';
  return group(w.of('paint'), ball, fire);
}
function rally(o: THREE.Object3D, time: number, night: number) {
  const ball = o.getObjectByName('ball')!, fire = o.getObjectByName('fire') as THREE.Mesh, m = fire.material as THREE.MeshBasicMaterial, t = (time / BEAT) % 6, j = Math.floor(t), k = t - j, [a, b] = touch(j), [c, d] = touch(j + 1), y = ball.userData.y as number[];
  ball.position.set(a + (c - a) * k, 1.62 + y[j] + (y[(j + 1) % 6] - y[j]) * k + 9.8 * k * (1 - k) * BEAT * BEAT / 2, b + (d - b) * k); ball.rotation.set(time * 5, 0, time * 2);
  // Each sheet shows one picture after the other. The whole fire sways, sinks and flares up.
  fire.visible = night > 0.25; m.map!.offset.x = (Math.floor(time * 8) % 4) / 4; m.opacity = night * (0.8 + 0.12 * Math.sin(time * 7.3) + 0.08 * Math.sin(time * 17.9)); fire.position.x = 0.03 * Math.sin(time * 2.3); fire.scale.y = 1 + 0.02 * Math.sin(time * 5.1); flood(o, night, 0xff9a50, 0.05, 2);
}
/** Each of the four gets ready before the ball comes, and looks to where it goes next. */
function player(i: number, act: Act, time: number): number | undefined {
  if (i > 3) return undefined;
  const mine = RALLY.flatMap((p, j) => (p === i ? [j] : [])), round = 6 * BEAT, t = time % round; let near = mine[0], best = Infinity, doing: Doing = 'standR', from = 0;
  for (const j of mine) {
    const what: Doing = j % 3 ? 'throw' : 'catch', since = (t - j * BEAT + (what === 'throw' ? 1.2 : 0.75) + round) % round, wait = Math.abs(((t - j * BEAT + round / 2 + round) % round) - round / 2);
    if (since < 2.15) { doing = what; from = since / 2.2; } if (wait < best) { best = wait; near = j; }
  }
  act.to(doing, from); return aim(near);
}
const BEACH: Stay[] = [
  ...TEAM.map(([x, z], i): Stay => [x, z, i < 2 ? 90 : 270, ['standR']]),
  [-30.6, -1.4, 95, ['clasp', 'standR']], [-28.8, 1.6, 80, ['hip', 'standL']], [-24.2, 1.2, 265, ['clap', 'standL']], [-25.2, -1.8, 275, ['standR', 'clasp']], [23.6, -0.6, 85, ['hip', 'standR']], [29.6, 0.9, 262, ['clap', 'standL']], [-1.4, -6.1, 178, ['drink', 'standL']], [-0.4, -6.5, 186, ['snap', 'talk']],
  ...FIRES.flatMap(([x, z], i): Stay[] => [[0.3, 2.3], [2.2, 2.4], [4.1, 2.5]].slice(i).map(([a, r], k): Stay => { const q = a + i; return [x + Math.cos(q) * (r + 0.2), z + Math.sin(q) * (r + 0.2), Math.atan2(-Math.cos(q), Math.sin(q)) / rad, k % 2 ? ['sitTalk', 'sit'] : ['sitCup', 'sit']]; })),
];

// ---------------------------------------------------------------- Seacrest. x runs along the shore to the south-east, -z out into the bay. The map brings the floor of the fishing pier, this brings all that stands on and under it, and the floats of the water taxi.

const SEACREST = 45, plank = 0x6c6153, wet = 0x3a332c, beam_ = 0x564b3f, alu = 0xb9bfc2, slate = 0x5e646b, plum = 0x6a5f56, teal = 0x3e8fa3, kerb = 0xa7a49a;
/** The outer edges of the fishing pier where it needs a rail, and on both sides of the way to the gangway. */
const PIER: P2[][] = [[[-19.3, 0.4], [-19.3, -45.8], [19.9, -45.8], [19.9, -38.8], [-16.3, -38.8], [-16.3, -4.9], [-12.6, -4.9], [-12.6, -10.1]], [[-9.3, -10.1], [-9.3, -4.9], [-6.4, -4.9], [-6.4, -8.6], [6.9, -8.6], [6.9, 5.4]], [[-16.2, -11.7], [-12.7, -10.3]], [[-9.2, -9.1], [-6.5, -8.1]]];
/** The gangway from the edge of the quay down to the floats, the walkway behind the pier, and the landing at its end. */
const GANG: P2 = [-12.4, -9.5], TOP = -10.3, FOOT = -32.6, WALK: P2 = [-35.7, -31.8], STAGE = [24, 29, -46.2, -23.8] as const;
/** On the landing a ramp leads to a platform as high as the deck of the boat. */
const STEP = { x: 27.75, wide: 1.9, high: 1.2, from: -26, to: -36.3, end: -39.3 };
const between = (a: P2, b: P2, step: number): P2[] => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n + 1 }, (_, i): P2 => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };

/** Posts and boards along the edge of a wooden deck. The boards lie in the grain of the wood, the posts are plain. */
function fence(floor: Work, w: Work, line: P2[]) {
  for (let i = 1; i < line.length; i++) {
    const p = between(line[i - 1], line[i], 2.3);
    for (const q of [floor, w]) q.at(); for (let k = 0; k < p.length; k++) {
      const [x, z] = p[k]; w.stand(DECK, x, z).box(0x4b4237, x, -0.2, z, 0.15, 0.62, 0.15).box(beam_, x, 0.42, z, 0.15, 0.7, 0.15); if (!k) continue; const [u, v] = p[k - 1]; floor.drape(DECK);
      for (const y of [0.3, 0.58, 0.86]) floor.bar(plank, [u, y, v], [x, y, z], 0.05, 0.14); floor.bar(0x7b6f5f, [u, 1.15, v], [x, 1.15, z], 0.24, 0.06);
    }
  }
}
const FINGERS = [-7.75, -5.85, -4], PLANK = 0.11;
/** The decks one can ride on: from x to x, from z to z. */
const DECKS = [[-19.5, -16.1, -38.7, 0.7], [-19.5, 20.1, -46, -38.7], [-16.1, -6.5, -4.85, 0.7], [-6.5, 7, -8.7, 0.7], [1.9, 7, 0.7, 5.6], [GANG[0], GANG[1], TOP, -4.8]] as const;
/** Boards across a deck, one after the other along x or z. Long ones have joints, so that they follow the ground. */
function boards(w: Work, x0: number, x1: number, z0: number, z1: number, along: 'x' | 'z', y: number, c = plank, step = 0.5, on = DECK) {
  if (on === SEA) w.afloat(); else w.at().drape(on); const [a, b] = along === 'z' ? [z0, z1] : [x0, x1], [c0, c1] = along === 'z' ? [x0, x1] : [z0, z1], n = Math.round((b - a) / step), m = on === DECK ? Math.ceil((c1 - c0) / 3.4) : 1, shades = [c, c - 0x060606, c + 0x070605, c - 0x0b0a09, c + 0x030303];
  for (let i = 0; i < n; i++) { const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n, k = shades[Math.floor(hash(i, Math.round(x0)) * 5)]; for (let j = 0; j < m; j++) { const u = c0 + (c1 - c0) * j / m, v = c0 + (c1 - c0) * (j + 1) / m; if (along === 'z') w.face(k, [u, y, p], [v, y, p], [v, y, q], [u, y, q]); else w.face(k, [p, y, u], [p, y, v], [q, y, v], [q, y, u]); } }
}
/** A wooden pile: green and dark where the tide reaches, lighter above it. */
const pile = (w: Work, x: number, z: number, r = 0.19) => { w.at().stand(DECK, x, z); [[-6.6, -3.9, 0x20271f], [-3.9, -2.9, 0x2c2c24], [-2.9, -1.6, 0x3c352d], [-1.6, -0.05, 0x4d443a]].forEach(([a, b, c]) => w.pipe(c, [x, a, z], [x, b, z], r * (1.03 - a * 0.012), r * (1.03 - b * 0.012), 7)); };
/** Tall piles of grey steel with white caps that hold the floats, and rise and fall not at all. */
const guide = (w: Work, x: number, z: number) => { w.afloat(x, z).pipe(0x6f5c4a, [0, -2, 0], [0, 0.35, 0], 0.318, 0.316, 10).pipe(0xa5a8a5, [0, 0.35, 0], [0, 5.4, 0], 0.31, 0.31, 10).round(0xf1f1ec, [[0.36, 5.35], [0.36, 5.6], [0, 6.25]], 0, 0, 10).box(0x565c5e, 0, -0.1, 0, 0.86, 0.13, 0.86); };
/** Floats of concrete one behind the other, with a timber along both edges. */
function raft(c: Work, w: Work, x0: number, x1: number, z0: number, z1: number) {
  const long = x1 - x0 > z1 - z0, a = long ? x0 : z0, l = long ? x1 - x0 : z1 - z0, n = Math.round(l / 6);
  for (let i = 0; i < n; i++) { const m = a + l * (i + 0.5) / n, k = l / n - 0.07; c.afloat().prism(kerb - 0x101010, long ? rect(k, z1 - z0, m, (z0 + z1) / 2) : rect(x1 - x0, k, (x0 + x1) / 2, m), -1, 0, undefined, [kerb, kerb - 0x050505, kerb + 0x040404][i % 3]); }
  w.afloat(); for (const s of [0, 1]) { const u = s ? 1 : -1; if (long) w.bar(0x5b5145, [x0, -0.17, s ? z1 + 0.07 : z0 - 0.07], [x1, -0.17, s ? z1 + 0.07 : z0 - 0.07], 0.16, 0.28); else w.bar(0x5b5145, [(s ? x1 : x0) + u * 0.07, -0.17, z0], [(s ? x1 : x0) + u * 0.07, -0.17, z1], 0.16, 0.28); }
}
/** A lamp on a hooked pole. */
function hook(w: Work, l: Work, x: number, z: number, look: number, kind = DECK, high = 3.6, c = 0x23282a) {
  for (const q of [w, l]) if (kind === SEA) q.afloat(x, z, look); else q.at(x, z, look).stand(kind); w.round(c, [[0.12, 0], [0.12, 0.35], [0.055, 0.5], [0.045, high]], 0, 0, 8);
  const p: P3[] = [0, 1, 2, 3, 4, 5].map((i) => [0, high + Math.sin(i * pi / 5) * 0.36, -0.36 + Math.cos(i * pi / 5) * 0.36]); for (let i = 1; i < 6; i++) w.pipe(c, p[i - 1], p[i], 0.03, 0.03, 5);
  w.round(c, [[0.05, high], [0.07, high - 0.1], [0.24, high - 0.26], [0.22, high - 0.28]], 0, -0.72, 10); l.round(0xffffff, [[0.17, high - 0.28], [0.12, high - 0.38], [0, high - 0.42]], 0, -0.72, 8);
}

function seacrest() {
  const floor = new Work(), c = new Work(), w = new Work(), g = new Work(), l = new Work(); g.rooms = new Work();
  // How far down the gangway: from the boards on the quay to the floats.
  w.slope = (_x, z, level) => { const t = Math.min(1, Math.max(0, (TOP - z) / (TOP - FOOT))); return (level(-10.95, -9.4, DECK) + PLANK + 0.05) * (1 - t) + (level(BAY[0], BAY[1], SEA) + FLOAT + 0.04) * t; };
  // The fishing pier: boards, beams, piles, rails.
  boards(floor, -19.45, -16.1, -38.7, 0.6, 'z', PLANK); boards(floor, -19.45, 20.05, -45.95, -38.65, 'x', PLANK); boards(floor, -16.1, -6.5, -4.85, 0.7, 'x', PLANK); boards(floor, -6.5, 7, -8.65, 0.7, 'x', PLANK); boards(floor, 1.9, 7, 0.7, 5.6, 'z', PLANK); boards(floor, GANG[0] - 0.1, GANG[1] + 0.1, TOP, -4.85, 'z', PLANK + 0.05); // Over the map's own slab, which ends here at a slant.
  for (const line of [[[-19.55, 0.5], [-19.55, -46.05], [20.15, -46.05], [20.15, -38.55], [-16, -38.55], [-16, -4.75], [-6.6, -4.75]], [[-6.6, -8.75], [7.1, -8.75], [7.1, 5.6]]] as P2[][])
    for (let i = 1; i < line.length; i++) { const p = between(line[i - 1], line[i], 4.6); w.at().drape(DECK); for (let k = 1; k < p.length; k++) for (const [y, h, q] of [[-0.12, 0.42, 0x4a4137], [-0.55, 0.42, wet]]) w.bar(q, [p[k - 1][0], y, p[k - 1][1]], [p[k][0], y, p[k][1]], q === wet ? 0.12 : 0.18, h); }
  for (let z = -10.2; z > -38; z -= 3.6) { for (const x of [-19, -16.5]) pile(w, x, z); w.at().stand(DECK, -17.7, z).bar(wet, [-19.4, -0.4, z], [-16.1, -0.4, z], 0.28, 0.34); }
  for (let x = -19; x < 20.5; x += 3.55) { for (const z of [-45.5, -42.2, -39.1]) pile(w, x, z); w.at().stand(DECK, x, -42.2).bar(wet, [x, -0.4, -45.9], [x, -0.4, -38.7], 0.28, 0.34); } for (let x = -6.1; x < 7; x += 3.2) pile(w, x, -8.3);
  PIER.forEach((p) => fence(floor, w, p));
  // Benches in the middle of the arm, tackle boxes, and rods that lean on the rail.
  for (const x of [-9, 2, 13]) { for (const q of [floor, w]) q.at(x, -42).stand(DECK); for (const s of sides) floor.box(plank, 0, 0.44, s * 0.14, 1.9, 0.06, 0.24); for (const u of [-0.7, 0.7]) w.box(0x5d656a, u, 0, 0, 0.09, 0.44, 0.3); }
  [[-12.5, 0x2f6b4a], [-4.6, 0x3a4048], [6.2, 0x9a3d2e], [15.4, 0x2c5d8a]].forEach(([x, q], i) => w.at(x, -44.4, 15 * i).stand(DECK).box(q, 0, 0.08, 0, 0.46, 0.26, 0.28).box(0xd8d4c6, 0.62, 0.08, 0.1, 0.34, 0.36, 0.34));
  for (const [x, z, a] of [...ANGLERS.map(([x, z, a]): P3 => [x, z, a]), [-10.6, -45.2, 0], [4.4, -45.2, 0], [11.4, -45.2, 0]] as P3[]) { const held = ANGLERS.some((q) => q[0] === x); w.at(x, z, a).stand(DECK); const p: P3 = held ? [0.14, 1.22, -0.28] : [0, 1.1, -0.55], tip: P3 = held ? [0.2, 2.75, -2.5] : [0.1, 2.9, -2.1]; w.pipe(0x2b2d30, [p[0], p[1] - 0.3, p[2] + 0.34], tip, 0.017, 0.006, 4).pipe(0x8a8f92, [p[0], p[1] + 0.02, p[2] - 0.02], [p[0], p[1] - 0.09, p[2] - 0.02], 0.05, 0.05, 6).bar(0xdfe4e6, tip, [tip[0], -3.5, tip[2] - 1.6], 0.006); }
  // The gangway: a bridge of aluminium that hangs from the quay and slopes down to the floats, its rails with slanting posts between two broad bars.
  boards(w, GANG[0], GANG[1], FOOT, TOP, 'z', 0, 0x8f9496, 0.62, SLOPE);
  for (const X of GANG) {
    const n = 19, p = between([X, TOP], [X, FOOT], (TOP - FOOT) / n); w.at().drape(SLOPE);
    for (let i = 0; i < n; i++) {
      const a = p[i][1], e = p[i + 1][1], m = (a + e) / 2, inside = X + (X < -11 ? 0.08 : -0.08);
      w.bar(alu, [X, 1.13, a], [X, 1.13, e], 0.15, 0.22).bar(alu, [X, -0.23, a], [X, -0.23, e], 0.15, 0.36).bar(alu, [X, -0.09, a], [X, 1.05, m], 0.1).bar(alu, [X, 1.05, m], [X, -0.09, e], 0.1);
      for (const y of [0.21, 0.45, 0.69, 0.91]) w.bar(0xccd1d3, [inside, y, a], [inside, y, e], 0.032);
    }
  }
  w.at().stand(DECK, -10.95, -9.4).box(0x6d7476, -10.95, 0.06, TOP - 0.05, 2.9, 0.07, 0.5); w.afloat().box(0x6d7476, -10.95, 0, FOOT - 0.35, 2.9, 0.05, 0.8);
  // It is closed at the top by a gate with two leaves.
  w.at(-10.95, TOP + 0.35).stand(DECK); for (const s of sides) { w.box(0x7d8587, s * 1.5, 0, 0, 0.13, 1.62, 0.13).bar(alu, [s * 1.42, 0.24, 0], [s * 0.04, 0.24, 0], 0.05).bar(alu, [s * 1.42, 1.42, 0], [s * 0.04, 1.42, 0], 0.05).box(0x7d8587, s * 0.05, 0.2, 0, 0.06, 1.26, 0.06); for (let i = 1; i < 10; i++) w.bar(alu, [s * (0.05 + i * 0.137), 0.24, 0], [s * (0.05 + i * 0.137), 1.42, 0], 0.026); } w.box(0x1f4468, 0, 0.84, 0.05, 1.5, 0.34, 0.03);
  // The floats: the walkway, the landing, and the small dock for kayaks, with low rails of pipe.
  raft(c, w, GANG[0], STAGE[0] - 0.05, WALK[0], WALK[1]); raft(c, w, STAGE[0], STAGE[1], STAGE[2], STAGE[3]);
  boards(floor, -9.1, -3.5, -31.65, -30.6, 'x', -0.02, plank, 0.5, SEA); w.afloat().box(0x272c2c, -6.3, -0.95, -31.12, 5.5, 0.9, 0.95);
  FINGERS.forEach((x) => { boards(floor, x - 0.45, x + 0.45, -30.6, -26.1, 'z', -0.02, plank, 0.5, SEA); w.afloat().box(0x272c2c, x, -0.95, -28.35, 0.84, 0.9, 4.4); }); guide(w, -9.6, -28.4);
  const [xa, xb, za, zb] = [GANG[0] + 0.1, STAGE[0] + 0.1, WALK[0] + 0.1, WALK[1] - 0.1], far = STAGE[1] - 0.12;
  w.afloat(); for (const line of [[[xa, zb], [xa, za], [xb, za], [xb, STAGE[2] + 0.1], [far, STAGE[2] + 0.1], [far, STEP.end - 0.4]], [[-3.3, zb], [xb, zb], [xb, STAGE[3] - 0.1], [far, STAGE[3] - 0.1], [far, STEP.to + 0.6]]] as P2[][]) rail(w, 0xc3c8ca, line.map(([x, z]): P3 => [x, 0, z]), 1.02, 2, [0.5, 1], 0.05);
  // The landing has rubber along its side for the boat. Grey piles with white caps hold all of it, here two and two.
  for (let z = -45; z < -24; z += 4) w.afloat().box(0x2c2f30, STAGE[1] + 0.12, -0.75, z, 0.22, 0.72, 0.6); for (const z of [-43.6, -30.4]) w.afloat(24.7, z).box(0xd7d9d4, 0, 0, 0, 0.5, 0.95, 0.95).box(0x2f5da0, 0, 0.95, 0, 0.55, 0.06, 1);
  for (const [x, z] of [[23.2, -47.6], [23.2, -29.9], [23.2, -22.9], [29.6, -48.2], [29.6, -22.6]]) for (const u of [0, 1.15]) guide(w, x, z + u); for (const [x, z] of [[-13.2, -33.2], [2.6, -36.35], [13.6, -36.35], [2.6, -31.15], [13.6, -31.15]]) guide(w, x, z);
  // The ramp and the platform by which one boards.
  { const { x, wide, high, from, to, end } = STEP, a = x - wide / 2, b = x + wide / 2, m = (to + end) / 2; w.afloat().sheet(0x9ba0a2, [[a, 0.05, from], [b, 0.05, from], [b, high, to], [a, high, to]], 0.09).box(0x9ba0a2, x, high - 0.09, m, wide, 0.09, to - end);
    for (const s of [a, b]) { w.bar(alu, [s, -0.02, from], [s, high - 0.08, to], 0.07, 0.2).bar(alu, [s, high - 0.08, to], [s, high - 0.08, end], 0.07, 0.2); for (const [z, y] of [[-31.4, 0.62], [to, high], [end, high]]) w.bar(alu, [s, 0, z], [s, y - 0.1, z], 0.09); }
    rail(w, alu, [[a, 0.05, from], [a, high, to], [a, high, end], [b, high, end], [b, high, BERTH[1] + DOOR - 0.75]], 1.05, 1.9, [0.36, 0.68, 1]); rail(w, alu, [[b, 0.05, from], [b, high, to], [b, high, BERTH[1] + DOOR + 0.75]], 1.05, 1.9, [0.36, 0.68, 1]); }
  // A small crane with its chain, the sign, and lamps along the way.
  w.at(5.6, -7.6, 40).stand(DECK).pipe(0x2a2e30, [0, 0, 0], [0, 3.3, 0], 0.07, 0.07, 8).pipe(0x2a2e30, [0, 3.3, 0], [0, 3.75, -1.5], 0.06, 0.05, 8).bar(0x2a2e30, [0, 2.5, 0], [0, 3.5, -0.8], 0.05); for (let i = 0; i < 9; i++) w.bar(0x55595b, [0, 3.68 - i * 0.13, -1.48], [0, 3.58 - i * 0.13, -1.48], i % 2 ? 0.05 : 0.02, i % 2 ? 0.02 : 0.05);
  for (const s of sides) w.at(-10.95, -4.6, 180).stand(DECK).box(0x3c4a55, s * 1.72, 0, 0, 0.12, 3.1, 0.12); w.box(0x1f4468, 0, 2.55, 0, 4.9, 0.62, 0.1);
  hook(w, l, -18.9, -45.3, 45); hook(w, l, 19.5, -45.3, 315); hook(w, l, -18.9, -22, 90); hook(w, l, 0.5, -45.4, 0); hook(w, l, 6.4, -7.9, 315); hook(w, l, -8.2, -4.4, 180); hook(w, l, 24.6, -45.5, 90, SEA); hook(w, l, 24.6, -24.5, 90, SEA); hook(w, l, 8.4, -35.2, 180, SEA); hook(w, l, -11.9, -35.2, 180, SEA);
  // Kayaks on the small dock, and on racks beside the house of those who lend them.
  const kayak = (x: number, y: number, z: number, look: number, q: number, on: number) => { if (on === SEA) w.afloat(x, z, look); else w.at(x, z, look).stand(on); const r = (k: number, u: number): P3 => [Math.sin(u) * 0.31 * k, y + 0.17 - Math.cos(u) * 0.17 * Math.max(k, 0.4), 0]; const ends = [[-2.1, 0.02], [-1.5, 0.55], [-0.5, 1], [0.5, 1], [1.5, 0.55], [2.1, 0.02]]; for (let i = 1; i < 6; i++) for (let k = 0; k < 6; k++) { const [a, p] = ends[i - 1], [b, h] = ends[i], f = (e: number, s: number, m: number): P3 => { const v = r(s, m * tau / 6 + 0.5); return [v[0], v[1], e]; }; w.face(k === 2 || k === 3 ? q + 0x0c0c0c : q, f(a, p, k), f(a, p, k + 1), f(b, h, k + 1), f(b, h, k)); } w.round(0x202326, [[0.2, y + 0.33], [0.2, y + 0.37], [0, y + 0.35]], 0, 0.1, 8); };
  const hues = [0xd8462f, 0xe7a52b, 0x2f7fb8, 0x4c9a52, 0xd96b2a, 0x7a4c9c], [rx, rz] = RACK; for (let i = 0; i < 12; i++) kayak(rx, 0.35 + Math.floor(i / 4) * 0.55, rz - 1.8 + (i % 2) * 2.9 + Math.floor((i % 4) / 2) * 0.8, 90, hues[(i * 5) % 6], GROUND); FINGERS.slice(0, 2).forEach((x, i) => kayak(x + 0.02, 0, -28.4, 3, hues[i * 2 + 1], SEA));
  for (const x of [rx - 1.7, rx + 1.7]) for (const z of [rz - 1.4, rz + 1.5]) { w.at(x, z).stand(); for (const u of [-0.8, 0.8]) w.box(0x514638, 0, -0.3, u, 0.1, 0.8, 0.1).box(0x6c6153, 0, 0.5, u, 0.1, 1.55, 0.1); for (const y of [0.28, 0.83, 1.38]) w.box(0x766a5a, 0, y, 0, 0.08, 0.08, 1.75); }
  // Buoys where the divers go down.
  [[34, -8, 0xd8402c], [27, -13, 0xd8402c], [12, -22, 0xd9c22e], [44, -14, 0xd9c22e], [-27, -30, 0xe9e6dc]].forEach(([x, z, q]) => w.at(x, z).stand(SEA).round(q, [[0, -0.2], [0.3, -0.05], [0.42, 0.2], [0.34, 0.46], [0.12, 0.6], [0.05, 0.72], [0, 0.73]], 0, 0, 9));
  boathouse(w, g, l); const glow = glowing(l, '#ffdca6', [
    { text: 'SEACREST BOATHOUSE', ink: '#f3f1ea', high: 0.27, at: [-17.85, 19.9, 90], y: 2.98, z: -0.16, bold: true }, { text: 'WEST SEATTLE WATER TAXI', ink: '#f3f1ea', high: 0.21, at: [-10.95, -4.6, 180], y: 2.76, z: -0.07, foot: DECK, bold: true },
    { text: 'GATE OPENS', ink: '#f3f1ea', high: 0.09, at: [-10.95, TOP + 0.35, 180], y: 1.05, z: -0.075, foot: DECK, bold: true }, { text: 'FOR EACH SAILING', ink: '#f3f1ea', high: 0.09, at: [-10.95, TOP + 0.35, 180], y: 0.91, z: -0.075, foot: DECK, bold: true },
  ]);
  const boat = taxi(); boat.name = 'boat'; boat.position.set(BERTH[0], LOW, BERTH[1]); boat.userData.y = LOW;
  // The map draws its own slab of the pier a little nearer than it is. The floors do the same, or it shows through them from above.
  const floors = floor.of('wood'); Object.assign(floors.material, { polygonOffset: true, polygonOffsetFactor: -2.4, polygonOffsetUnits: -36 });
  return group(floors, c.of('concrete'), w.of('paint'), g.of('glass'), glow, g.rooms.night(), boat);
}
const TABLES: P2[] = [[-16.9, 4.4], [-14.3, 6.7], [-17.4, 9], [-17.6, 12.4]], RACK: P2 = [-36.6, 17];
/** Who sits at a table: which table, how far along the bench, and on which side. */
const seat = (i: number, u: number, s: number, ways: Doing[]): Stay => { const [a, b] = turned([u, s * 0.74], 20 * i); return [TABLES[i][0] + a, TABLES[i][1] + b, 20 * i + (s < 0 ? 180 : 0), ways]; };
/** Three low houses in a row under ribbed grey metal, the middle one higher, with a gable over the door. Its long side looks at the cars. */
function boathouse(w: Work, g: Work, l: Work) {
  const house = (x0: number, x1: number, z0: number, z1: number, eave: number, over: number) => {
    const x = (x0 + x1) / 2, half = (x1 - x0) / 2 + over, k = 0.36, top = eave + half * k, a = z0 - over, b = z1 + over;
    for (const q of [w, g, l]) q.at().stand(OWN); w.prism(plum, rect(x1 - x0, z1 - z0, x, (z0 + z1) / 2), -1.6, eave - 0.02);
    for (const s of sides) {
      w.sheet(slate, [[x, top, a], [x, top, b], [x + s * half, eave, b], [x + s * half, eave, a]], 0.13, 0x3d4145); for (const z of row(Math.round((b - a) / 0.42), b - a - 0.06)) w.bar(0x62686f, [x, top + 0.012, (a + b) / 2 + z], [x + s * half, eave + 0.012, (a + b) / 2 + z], 0.04, 0.04);
      const e = s < 0 ? z0 : z1; w.at(x, e, s < 0 ? 0 : 180).lap(plum, eave - 0.1, top - 0.22, (y) => { const m = Math.min((x1 - x0) / 2, (top - 0.14 - y) / k); return [-m, m]; }, [], 0.24).at();
      for (const t of sides) w.bar(0x3d4145, [x, top - 0.12, s < 0 ? a : b], [x + t * half, eave - 0.12, s < 0 ? a : b], 0.06, 0.26);
    }
    w.bar(0x7a8188, [x, top + 0.06, a], [x, top + 0.06, b], 0.34, 0.05); return { x, top };
  };
  house(-29.7, -20.4, 3.9, 13.2, 2.5, 0.8); house(-31, -19.4, 13.1, 26.7, 3, 0.8); house(-30.1, -20.8, 26.6, 36.4, 2.5, 0.8);
  // Teal windows and doors, one after the other. In the evening there is light in the café and where the kayaks are, not in all rooms.
  const front = (x: number, z: number, look: number, top: number, room: number, list: [number, number, number][]) => { for (const q of [w, g, l]) q.at(x, z, look); for (const [u, wide, foot] of list) sash(w, g, [u - wide / 2, u + wide / 2, foot, top], teal, wide > 1.4 ? [1 / 3, 2 / 3] : [], foot < 0.5 ? [-0.34] : [0.72], { deep: -0.04, out: 0.1, trim: 0.12, room }); };
  front(-20.4, 8.5, 90, 2.15, 4, [[-3.2, 1.9, 0.9], [-0.7, 1.9, 0.9], [1.6, 1, 0.1], [3.5, 1.4, 0.9]]); front(-19.4, 19.9, 90, 2.45, 7, [[-5.2, 1.7, 0.9], [-3, 1.7, 0.9], [-0.75, 1.05, 0.1], [0.75, 1.05, 0.1], [3, 1.7, 0.9], [5.2, 1.7, 0.9]]); front(-20.8, 31.5, 90, 2.15, 0, [[-3.4, 1.8, 0.9], [-1, 1, 0.1], [1.2, 1, 0.1], [3.4, 1.8, 0.9]]);
  front(-25, 3.9, 0, 2.15, 4, [[-3.2, 1.8, 0.9], [-0.9, 1.8, 0.9], [1.2, 1.05, 0.1], [3.3, 1.7, 0.9]]); front(-29.7, 8.5, 270, 2.15, 4, [[-3, 1.9, 0.9], [0, 1.9, 0.9], [3, 1.9, 0.9]]); front(-31, 19.9, 270, 2.45, 7, [[-4.6, 1.9, 0.9], [-1.6, 1.9, 0.9], [1.6, 1.9, 0.9], [4.6, 1, 0.1]]); front(-30.1, 31.5, 270, 2.15, 0, [[-3, 1.4, 1.2], [1, 1, 0.1], [3.4, 1.4, 1.2]]); front(-25.4, 36.4, 180, 2.15, 0, [[-2.5, 1.8, 0.9], [2.5, 1.8, 0.9]]);
  // The gable over the door, on four posts.
  for (const q of [w, g, l]) q.at(-19.4, 19.9, 90); const G = 3.7, e = 2.95, k = 0.36, t = e + G * k;
  for (const s of sides) {
    w.sheet(slate, [[0, t, -1.75], [0, t, 3.2], [s * G, e, 0.5], [s * G, e, -1.75]], 0.13, 0x3d4145); for (let z = -1.7; z < 3; z += 0.42) { const x = z < 0.5 ? G : G * Math.max(0, (3.2 - z) / 2.7); w.bar(0x62686f, [0, t + 0.012, z], [s * x, t + 0.012 - x * k, z], 0.04, 0.04); }
    w.bar(0x3d4145, [0, t - 0.12, -1.75], [s * G, e - 0.12, -1.75], 0.06, 0.28); for (const x of [1.8, 3.35]) w.box(0x4a4139, s * x, -0.8, -1.2, 0.2, 3.65, 0.2); l.box(0xffffff, s * 1, 2.62, -0.7, 0.3, 0.06, 0.3);
    w.lap(plum, 2.85, t - 0.2, (y) => (s < 0 ? [Math.max(-G + 0.4, (y - t + 0.14) / k), 0] : [0, Math.min(G - 0.4, (t - 0.14 - y) / k)]), [], 0.24);
  }
  w.at(-17.9, 19.9, 90).box(plum, 0, 2.62, 0.02, 2 * G - 0.6, 0.26, 0.16).lap(plum, 2.85, t - 0.2, (y) => { const m = Math.min(G - 0.4, (t - 0.14 - y) / k); return [-m, m]; }, [], 0.24);
  l.at(); for (const [x, z] of [[-20.15, 6], [-20.15, 11.4], [-20.55, 29.4], [-20.55, 34], [-27.6, 3.65], [-22.4, 3.65]]) { l.stand(OWN).box(0xffffff, x, 2.2, z, 0.16, 0.16, 0.16); }
  // Tables under parasols.
  TABLES.forEach(([x, z], i) => { const c = i % 2 ? 0xe3a21c : 0x1f7f98; w.at(x, z, 20 * i).stand(); table(w, 0x8a7558); w.pipe(0xd9d5ca, [0, 0, 0], [0, 2.55, 0], 0.03, 0.03, 6).round(c, [[1.35, 1.92], [1.35, 2.05], [0.7, 2.38], [0, 2.6]], 0, 0, 8); });
}

/** The catamaran that crosses the bay to downtown: two hulls, two decks, an open stern. It lies with its bow to -z, and y is 0 at the water. */
const DOOR = -3.3;
function taxi() {
  const w = new Work(), g = new Work(), l = new Work(), hull = 0x878e91, foul = 0x26313a, white = 0xeceeec, blue = 0x86b3cc, dark = 0x2a3238; g.rooms = new Work();
  /** The other side as well. Points in the middle count once. */
  const both = (p: P2[]): P2[] => [...p, ...p.filter(([x]) => x > 0.01).map(([x, z]): P2 => [-x, z]).reverse()];
  // Each hull runs straight as far as the cabin. Then its side leans out and forward, without a step from the water to the deck.
  // Where a rib meets the deck, half the width there and at the water, how far its foot lies behind, the height of the deck, and the side towards the tunnel.
  const ribs = [[16, 4.95, 4.72, 0, 2.15, 2.25], [-4, 4.95, 4.72, 0, 2.15, 2.25], [-8, 4.95, 4.64, 0.12, 2.17, 2.3], [-10.6, 4.77, 4.34, 0.4, 2.23, 2.42], [-12.7, 4.4, 3.92, 0.75, 2.33, 2.58], [-14.4, 3.92, 3.5, 1.1, 2.44, 2.76], [-15.7, 3.42, 3.2, 1.42, 2.55, 2.9], [-16.6, 3.06, 3.02, 1.7, 2.63, 2.99]];
  const skin = ribs.map(([z, a, b, back, y, c]): P3[] => [[a, y, z], [a - (a - b) * 0.3, 1.25, z + back * 0.42], [b, 0.14, z + back * 0.85], [b - 0.14, -0.7, z + back], [Math.min(b - 0.02, c + 0.14), -0.7, z + back], [c, 0.14, z + back * 0.85], [c - 0.04, 1, z + back * 0.52], [Math.min(a - 0.02, c - 0.02), y, z + 0.04]]);
  for (const s of sides) for (let i = 1; i < skin.length; i++) for (let j = 0; j < 7; j++) if (j !== 6 || i > 4) { const q = (k: number, n: number): P3 => [s * skin[k][n][0], skin[k][n][1], skin[k][n][2]]; w.face([hull, hull - 0x050505, foul, foul, foul, 0x636b6e, 0x727a7d][j], q(i - 1, j), q(i, j), q(i, j + 1), q(i - 1, j + 1)); if (!j) { w.bar(0x20282e, [q(i - 1, 0)[0] + s * 0.03, q(i - 1, 0)[1] - 0.09, q(i - 1, 0)[2]], [q(i, 0)[0] + s * 0.03, q(i, 0)[1] - 0.09, q(i, 0)[2]], 0.08, 0.17); if (i > 4) w.face(0x8a8f8c, q(i - 1, 0), q(i, 0), q(i, 7), q(i - 1, 7)); } }
  // The tunnel between them has a round roof, seen from ahead and from astern.
  const arch = (k: number, up = 0): P2[] => both([[2.23 * k, 0.95], [1.95 * k, 1.36 + up * 0.6], [1.35 * k, 1.63 + up], [0.65 * k, 1.75 + up], [0, 1.78 + up]]), nose = arch(1.24, 0.12), tail = arch(1);
  for (let i = 1; i < nose.length; i++) w.face(0x6d7577, [nose[i - 1][0], nose[i - 1][1], -14.6], [nose[i][0], nose[i][1], -14.6], [tail[i][0], tail[i][1], -4], [tail[i - 1][0], tail[i - 1][1], -4]).face(0x5f6769, [tail[i - 1][0], tail[i - 1][1], -4], [tail[i][0], tail[i][1], -4], [tail[i][0], tail[i][1], 16], [tail[i - 1][0], tail[i - 1][1], 16]);
  w.plate(hull, [[3.7, 2.42], [2.8, 0.95], ...nose.slice(1, -1), [-2.8, 0.95], [-3.7, 2.42]], -14.72, 0.14).plate(hull, [[4.95, 2.15], [4.72, 0.14], [4.58, -0.7], [2.38, -0.7], ...tail, [-2.38, -0.7], [-4.58, -0.7], [-4.72, 0.14], [-4.95, 2.15]], 15.95, 0.08);
  w.prism(hull, both([[4.93, 15.98], [4.93, -8], [4.74, -10.6], [4.36, -12.7], [3.7, -14.6]]), 2.02, 2.15, undefined, 0x8a8f8c);
  // The lower saloon has a round front. One dark band of windows runs around it.
  const low: P2[] = [[4.55, 12], [4.55, -5.4], [4.2, -7.5], [3.3, -9.3], [1.8, -10.3], [0, -10.6]], lid: P2[] = [[4.55, 12], [4.55, -4.9], [4.15, -6.8], [3.24, -8.45], [1.75, -9.35], [0, -9.62]];
  w.prism(white, both(low), 2.15, 4.45, both(lid)); w.prism(white, both([[4.85, 15.6], [4.85, -5.1], [4.45, -7.1], [3.46, -8.85], [1.87, -9.8], [0, -10.1]]), 4.45, 4.7, undefined, 0x9aa09d);
  const girdle = (foot: P2[], head: P2[], y0: number, y1: number, room: number, wide = 0.1) => foot.forEach(([x, z], i) => { const a: P3 = [x, y0, z], b: P3 = [head[i][0], y1, head[i][1]]; if (wide) w.bar(white, [a[0] * 1.004, y0 - 0.02, a[2]], [b[0] * 1.004, y1 + 0.02, b[2]], wide); if (i) g.glaze(0x2c3538, [[foot[i - 1][0], y0, foot[i - 1][1]], a, b, [head[i - 1][0], y1, head[i - 1][1]]], room); });
  const level = (f: number): P2[] => both(low.slice(1).map(([x, z], i): P2 => { const [u, v] = lid[i + 1], X = x + (u - x) * f, Z = z + (v - z) * f; return [X + (X > 0 ? 0.03 : 0), Z - (i ? 0.03 : 0)]; }));
  girdle([[4.58, -4.3], ...level(0.35), [-4.58, -4.3]], [[4.58, -4.3], ...level(0.79), [-4.58, -4.3]], 2.95, 3.97, 6);
  const rows = [10.6, 8.9, 7.2, 5.5, 3.8, 2.1, 0.4, -1.3]; girdle(rows.map((z): P2 => [4.58, z]), rows.map((z): P2 => [4.58, z]), 2.95, 3.97, 6); girdle([...rows].reverse().map((z): P2 => [-4.58, z]), [...rows].reverse().map((z): P2 => [-4.58, z]), 2.95, 3.97, 6);
  for (const s of sides) {
    w.box(0x2f5f8f, s * 4.57, 2.45, 4.1, 0.04, 0.16, 15.4).box(0x2f5f8f, s * 4.57, 2.45, -4.8, 0.04, 0.16, 1.1).box(dark, s * 4.58, 2.2, 11.3, 0.05, 1.95, 0.9);
    // The door by which everybody comes aboard, with its leaf slid aside.
    w.box(0x15191b, s * 4.55, 2.16, DOOR, 0.06, 2.04, 1.44).box(0xd4d7d5, s * 4.6, 4.2, DOOR, 0.14, 0.14, 1.7).box(white, s * 4.65, 2.2, -1.78, 0.05, 2, 1.4).box(0x2c3538, s * 4.67, 3, -1.78, 0.04, 0.85, 0.8); for (const u of sides) w.box(0xd4d7d5, s * 4.6, 2.15, DOOR + u * 0.78, 0.14, 2.1, 0.12).bar(alu, [s * 4.8, 2.3, DOOR + u * 0.92], [s * 4.8, 3.5, DOOR + u * 0.92], 0.04);
    g.room([[s * 4.6, 2.2, DOOR + s * 0.7], [s * 4.6, 2.2, DOOR - s * 0.7], [s * 4.6, 4.18, DOOR - s * 0.7], [s * 4.6, 4.18, DOOR + s * 0.7]], 6);
    // Rails: around the open deck, on the bow as far as the door, and at the stern.
    rail(w, white, [[s * 4.75, 4.7, 4.8], [s * 4.75, 4.7, 15.5], [0, 4.7, 15.5]], 1.02, 1.5, [0.35, 0.67, 1], 0.04); rail(w, white, [[s * 4.85, 2.15, DOOR - 1], [s * 4.85, 2.17, -8], [s * 4.3, 2.3, -12.7], [s * 3.5, 2.4, -14.55], [0, 2.4, -14.55]], 1.02, 1.5, [0.35, 0.67, 1], 0.04); rail(w, white, [[s * 4.75, 2.15, 12.4], [s * 4.75, 2.15, 15.8], [s * 1.2, 2.15, 15.8]], 1.02, 1.5, [0.35, 0.67, 1], 0.04);
    w.pipe(0xf3f3ef, [s * 4.75, 5.15, 13.4], [s * 4.75, 5.15, 14.7], 0.34, 0.34, 9);
    for (const [z, y] of [[-1.4, 5.1], [11.3, 3.1]]) for (let i = 0; i < 10; i++) { const a = i * tau / 10, b = a + tau / 10, X = s * (y > 4 ? 3.84 : 4.66); w.bar(i % 5 ? 0xd9582b : 0xf3f3ef, [X, y + Math.cos(a) * 0.3, z + Math.sin(a) * 0.3], [X, y + Math.cos(b) * 0.3, z + Math.sin(b) * 0.3], 0.09); }
    w.box(white, s * 4.83, 4.78, 9.6, 0.06, 0.78, 5).bar(white, [s * 4.6, 4.7, 12.4], [s * 4.3, 6.75, 12.4], 0.1).bar(white, [s * 4.6, 4.7, 8.6], [s * 4.3, 6.75, 8.6], 0.1);
    l.box(0xffffff, s * 3.6, 4.36, 13.4, 0.5, 0.05, 0.16).box(0xffffff, s * 2.4, 6.68, 10.4, 0.6, 0.05, 0.14);
  }
  // Doors and windows look out over the open stern.
  for (const x of [-3.1, 3.1]) g.glaze(0x2c3538, [[x - 0.85, 2.95, 12.04], [x + 0.85, 2.95, 12.04], [x + 0.85, 3.97, 12.04], [x - 0.85, 3.97, 12.04]], 6);
  for (const x of [-0.72, 0.72]) { w.box(0xc9cdcb, x, 2.16, 12.02, 1.36, 2.04, 0.06); g.glaze(0x2c3538, [[x - 0.45, 2.5, 12.07], [x + 0.45, 2.5, 12.07], [x + 0.45, 3.95, 12.07], [x - 0.45, 3.95, 12.07]], 6); w.box(0x33383a, x * 0.22, 3, 12.1, 0.05, 0.4, 0.06); }
  // The upper cabin, and the wheelhouse at its front end, which stays dark.
  w.prism(white, both([[3.7, 4.6], [3.7, -5.6], [2.6, -8.4]]), 4.7, 5.5, both([[3.7, 4.6], [3.7, -5], [2.7, -7.6]])).prism(white, both([[3.7, 4.6], [3.7, -4], [2.75, -6.4]]), 6.42, 6.75).prism(0x20282a, both([[3.6, 4.5], [3.6, -4.9], [2.62, -7.5]]), 5.5, 6.42, both([[3.6, 4.5], [3.6, -4.05], [2.62, -6.45]]));
  const up = [4.4, 2.8, 1.2, -0.4, -2, -3.4]; girdle(up.map((z): P2 => [3.67, z]), up.map((z): P2 => [3.67, z]), 5.5, 6.42, 6, 0.12); girdle([...up].reverse().map((z): P2 => [-3.67, z]), [...up].reverse().map((z): P2 => [-3.67, z]), 5.5, 6.42, 6, 0.12);
  girdle(both([[3.67, -3.4], [3.67, -4.97], [2.69, -7.57]]), both([[3.67, -3.4], [3.67, -4.12], [2.71, -6.52]]), 5.5, 6.42, 0, 0); for (const x of [-2.69, -1.35, 0, 1.35, 2.69]) w.bar(white, [x, 5.5, -7.6], [x, 6.45, -6.52], 0.1);
  w.prism(blue, both([[4.35, 13], [4.35, -4.6], [3, -7.6]]), 6.75, 6.98); w.prism(white, both([[4.1, 12.6], [4.1, -4.2], [2.8, -7]]), 6.98, 7.03);
  for (const z of [6.2, 8, 9.8, 11.6, 13.4]) for (const x of [-2.6, 0, 2.6]) w.box(0x3f6f94, x, 5.1, z, 2, 0.08, 0.45).box(0x3f6f94, x, 5.15, z + 0.24, 2, 0.5, 0.06).box(0x7c8284, x, 4.7, z, 1.6, 0.4, 0.1);
  // Mast, radar, aerials and the flag at the stern.
  w.bar(white, [0, 7, 0.8], [0, 9, 1.4], 0.22).bar(white, [-1.5, 8.2, 1.2], [1.5, 8.2, 1.2], 0.1).box(white, 0, 8.55, 0.6, 1.7, 0.14, 0.2).round(white, [[0.32, 7.03], [0.36, 7.3], [0.2, 7.62], [0, 7.7]], 1.6, 2.6, 8).round(white, [[0.3, 7.03], [0.3, 7.25], [0, 7.5]], -1.6, 3.4, 8);
  for (const [x, h] of [[-1.5, 3.6], [1.5, 2.8], [0.6, 2.1]]) w.pipe(white, [x, 8.2, 1.2], [x, 8.2 + h, 1.4], 0.018, 0.006, 4);
  w.bar(0xb8bcbc, [0, 5.7, 15.5], [0, 7.7, 16.1], 0.05); for (let i = 0; i < 7; i++) for (let k = 0; k < 4; k++) { const p = (u: number, v: number): P3 => [0.05 * Math.sin(u * 5) * u, 7.6 - v * 0.75 - u * 0.16, 16.05 + u * 1.25]; w.face(i < 4 && k < 2 ? 0x27386b : i % 2 ? 0xefece4 : 0xb42a30, p(k / 4, i / 7), p((k + 1) / 4, i / 7), p((k + 1) / 4, (i + 1) / 7), p(k / 4, (i + 1) / 7)); }
  // The plank from the platform on the landing to the door, and the ropes.
  const edge = STEP.x + STEP.wide / 2 - BERTH[0]; w.sheet(0x9da2a3, [[edge - 0.05, STEP.high + FLOAT + 0.05, DOOR - 0.68], [edge - 0.05, STEP.high + FLOAT + 0.05, DOOR + 0.68], [-4.62, 2.2, DOOR + 0.68], [-4.62, 2.2, DOOR - 0.68]], 0.07); for (const u of sides) rail(w, alu, [[edge, STEP.high + FLOAT, DOOR + u * 0.68], [-4.95, 2.17, DOOR + u * 0.68]], 1, 1.5);
  for (const [a, b] of [[[-4.6, 2.3, -11.6], [-5.72, FLOAT + 0.1, -8.9]], [[-4.9, 2.2, 14.6], [-5.72, FLOAT + 0.1, 10]]] as [P3, P3][]) w.pipe(0xd2cab2, a, b, 0.03, 0.03, 5).box(0x33383a, b[0], FLOAT, b[2], 0.14, 0.14, 0.42);
  const signs = glowing(l, '#fff1d6', [{ text: 'WATER TAXI', ink: '#27568a', high: 0.4, at: [4.86, 9.6, 90], y: 4.98, z: -0.02, bold: true }, { text: 'WATER TAXI', ink: '#27568a', high: 0.4, at: [-4.86, 9.6, 270], y: 4.98, z: -0.02, bold: true }, ...([[4.96, -6.2, 90], [-4.96, -6.2, 270]] as P3[]).map((at): Word => ({ text: 'DOC MAYNARD', ink: '#f1f1ee', high: 0.46, at, y: 1.5, z: -0.02 })), { text: 'DOC MAYNARD', ink: '#f1f1ee', high: 0.18, at: [0, 16.03, 180], y: 1.86, z: -0.03 }]);
  return group(w.of('paint'), g.of('glass'), signs, g.rooms.night());
}
const BERTH: P2 = [34.5, -34.5];
/** Who fishes: where they stand on the arm of the pier and the way they look. */
const ANGLERS: P3[] = [[-14.6, -45.15, -8], [-7.4, -45.2, 6], [1.6, -45.15, -4], [8.4, -45.2, 10], [16.9, -45.1, 0], [19.2, -42, 90]];
const SHORE: Stay[] = [
  ...ANGLERS.map(([x, z, a]): Stay => [x, z, a, ['brolly'], PLANK]), [-9.3, -41.84, 0, ['sitCup', 'sit'], PLANK], [-8.6, -41.86, 5, ['sitTalk', 'sit'], PLANK], [3.4, -43.2, 180, ['talk', 'standL'], PLANK], [4.3, -42.6, 220, ['pockets', 'standR'], PLANK],
  [25.4, -36.8, 80, ['read', 'standL'], AFLOAT], [25.2, -38.6, 150, ['talk', 'drink'], AFLOAT], [25.7, -39.6, 340, ['clasp', 'talk'], AFLOAT], [25.6, -27.6, 60, ['straps', 'read'], AFLOAT], [6, -34.4, 0, ['snap', 'standL'], AFLOAT], [27.4, -38.6, 40, ['clasp', 'standR'], AFLOAT - STEP.high],
  seat(0, -0.4, -1, ['sitTalk', 'sitCup']), seat(0, 0.3, 1, ['sitCup', 'sit']), seat(1, -0.45, 1, ['sit', 'sitTalk']), seat(1, 0.4, 1, ['sitTalk', 'sit']), seat(1, 0, -1, ['sitCup', 'sit']), seat(3, 0.2, -1, ['sitCup', 'sit']),
];
/** For the map the way to the boat is a path as high as the land, and the small dock a pier. Here they float four metres lower. So what the map draws of them over the water is folded to nothing. */
const afloat = ([x, z]: P2) => z < -10.6 && x > -13.2 && ((x < -8.9 && z > -37) || (x < 31 && z > -36.9 && z < -25.5) || (x > 23 && x < 31 && z > -47.5 && z < -22.5));
/** Its railing on the edge of the quay runs across the gangway as well. The model has a fence of its own there. */
const edge_ = ([x, z]: P2) => x > -17 && x < -5.9 && z > -12.2 && z < -7.4;
const swept = new WeakSet<object>();
function sweep(o: THREE.Object3D, world: World) {
  for (const t of world.tiles.values()) {
    const d = t.data, X = d.x - o.position.x, Z = d.z - o.position.z; if (swept.has(t.group) || X > 60 || Z > 60 || X + d.size < -60 || Z + d.size < -60) continue; swept.add(t.group);
    for (const m of t.group.children as THREE.Mesh[]) {
      // Only the pavings, and the roofs, to which the sides of a pier belong.
      const paving = m.renderOrder === 4, { position } = m.geometry.attributes, { index } = m.geometry; if (!index || !(paving || m.renderOrder === 0)) continue;
      const kept = position.array.length ? { pos: position.array, idx: index.array } : t.roofs?.idx.length === index.count ? t.roofs : null;
      // What the graphics card has taken cannot be read again. Then the square is asked for once more, and comes while nobody looks.
      if (!kept) { if (paving && !d.lod && (o.userData.again = (o.userData.again ?? 0) + 1) < 3) { d.missing = (d.missing ?? 0) | 16384 | LATE; t.retry = 0; t.mended = false; } continue; }
      const { pos, idx } = kept, high = o.position.y - 3; let any = false;
      const at = (i: number) => turned([pos[i * 3] + X, pos[i * 3 + 2] + Z], -SEACREST), over = (i: number) => pos[i * 3 + 1] > high && afloat(at(i)), rail_ = (l: number[]) => l.every((i) => edge_(at(i))) && l.some((i) => pos[i * 3 + 1] > o.position.y + 0.8);
      for (let i = 0; i < idx.length; i += 3) { const n = +over(idx[i]) + +over(idx[i + 1]) + +over(idx[i + 2]); if (n === 3 || (paving ? n : rail_([idx[i], idx[i + 1], idx[i + 2]]))) { idx[i + 1] = idx[i + 2] = idx[i]; any = true; } }
      if (any) { index.array = idx as THREE.TypedArray; index.needsUpdate = true; }
    }
  }
}

// ---------------------------------------------------------------- The Junction, around the crossing of California Avenue and Alaska Street. x is east, z is south.

const buff = 0xd6c39b, terra = 0xd2c5aa, royal = 0x27479c, brickRed = 0x4f2e26, ivory = 0xe9e2cf, green = 0x1f5b45;
/** Where the two old corners stand: the middle of the frame of each wall, and its bearing. */
const HAMM: P2 = [-13.65, -11.2], TILT = 1.25, CAMP = { x0: 11.3, x1: 47.1, z0: -19.7, z1: -9.8, lift: 0.3 };
/** The signs for those who walk, one on each corner. */
const WAYS: P3[] = [[-12.1, -9.9, 135], [10.1, -8.6, 225]];
function junction() {
  const b = new Work(), h = new Work(), w = new Work(), g = new Work(), l = new Work(), night = (g.rooms = new Work()), all = [b, h, w, g, l], to = (x: number, z: number, look: number, y = 0) => all.forEach((q) => q.at(x, z, look, y).stand(OWN)); all.forEach((q) => { q.round_ = true; }); h.tile = BRICK;
  /** A door stands on the pavement in front of it, wherever the floor of the house is. */
  const door = (x: number, lift: number, frame: number, leaf: number, high: number, room: number) => {
    for (const q of [w, g]) q.stand(GROUND, x, -0.7); const y = RISE.walk - lift + 0.03; w.box(0x8d887d, x, y - 0.4, -0.16, 1.5, 0.4, 0.42);
    for (const s of sides) w.box(frame, x + s * 0.66, y, -0.06, 0.12, high - y, 0.24); w.box(frame, x, y + 2.28, -0.06, 1.24, 0.12, 0.24).box(leaf, x, y, -0.03, 1.2, 2.28, 0.12); g.pane([x - 0.38, x + 0.38, y + 0.42, y + 2.06], -0.1, room, 0x39423f); g.pane([x - 0.6, x + 0.6, y + 2.4, high], -0.1, 8); w.bar(0xb9a15c, [x + 0.48, y + 0.95, -0.13], [x + 0.48, y + 1.4, -0.13], 0.035);
    for (const q of [w, g]) q.stand(OWN);
  };
  hamm(h, w, g, l, to, door); campbell(b, w, g, l, (x, z, look) => to(x, z, look, CAMP.lift), door);
  // Lanterns along the pavement, and the sign that everybody here knows: all ways at once.
  for (const [x, z, a] of [[-11.1, -16, 90], [-11.1, -24, 90], [-21, -9.1, 180], [-36, -9.5, 180], [9, -13.5, 270], [9, -21, 270], [20.6, -7.5, 180], [34.6, -7.5, 180]]) lantern(w, l, x, z, a);
  for (const [x, z, a] of WAYS) { w.at(x, z, a).stand().pipe(0x9ba1a3, [0, 0, 0.06], [0, 3.12, 0.06], 0.035, 0.035, 6).box(0x1d1d1d, 0, 1.93, 0.004, 0.9, 1.13, 0.024).box(0xf0efe9, 0, 1.945, 0, 0.87, 1.1, 0.03).box(0x274a9a, 0, 1.97, -0.006, 0.82, 0.26, 0.03); }
  const words: Word[] = [
    { text: 'EASY', ink: '#b3262b', high: 0.34, at: [...SIGN, 135], x: 0.36, y: 6.6, z: -0.2, bold: true }, { text: 'STREET', ink: '#b3262b', high: 0.34, at: [...SIGN, 135], x: -0.16, y: 6.17, z: -0.2, bold: true },
    { text: 'YES', ink: '#1d1d1d', high: 0.22, at: [...SIGN, 135], y: 5.42, z: -0.2, bold: true }, { text: 'WE HAVE', ink: '#1d1d1d', high: 0.22, at: [...SIGN, 135], y: 5.08, z: -0.2, bold: true }, { text: 'TURNTABLES', ink: '#1d1d1d', high: 0.22, at: [...SIGN, 135], y: 4.74, z: -0.2, bold: true },
    { text: '4218', ink: '#24483a', high: 0.36, at: [25.4, CAMP.z1, 180, 0], y: 3.4, z: -1.76, bold: true },
    ...WAYS.flatMap((at) => (['WALK', 'ALL WAYS', 'WITH', 'WALK'].map((text, i): Word => ({ text, ink: i === 3 ? '#f4f3ee' : '#1d1d1d', high: 0.115, at, y: [2.83, 2.61, 2.39, 2.04][i], z: -0.026, foot: GROUND, bold: true })))),
  ];
  const flag = new Work(); for (let i = 0; i < 13; i++) for (let k = 0; k < 8; k++) { const p = (u: number, v: number): P3 => [u * 1.7, -v * 0.95 - u * u * 0.18, 0.13 * Math.sin(u * 6 + v) * u]; flag.face(i < 7 && k < 3 ? 0x27386b : i % 2 ? 0xefece4 : 0xb42a30, p(k / 8, i / 13), p((k + 1) / 8, i / 13), p((k + 1) / 8, (i + 1) / 13), p(k / 8, (i + 1) / 13)); }
  const f = flag.of('paint'); f.name = 'flag'; f.position.set(-SIGN[0] - 0.02, 9.85, 0.02 - SIGN[1]);
  return group(b.of('brick'), h.skin(bricks()), w.of('paint'), g.of('glass'), glowing(l, '#ffd89c', words), night.night(), f);
}
const SIGN: P2 = [-12.95, -10.5];
type Door = (x: number, lift: number, frame: number, leaf: number, high: number, room: number) => void;
/** A cast lantern with a basket of flowers, as they stand along the avenue. */
function lantern(w: Work, l: Work, x: number, z: number, look: number) {
  for (const q of [w, l]) q.at(x, z, look).stand(); const c = 0x1d2b27;
  w.round(c, [[0.2, 0], [0.2, 0.25], [0.13, 0.4], [0.1, 0.9], [0.065, 1], [0.05, 3.25], [0.1, 3.3], [0.1, 3.36], [0.04, 3.4]], 0, 0, 8).round(c, [[0.24, 3.98], [0.2, 4.08], [0.07, 4.28], [0.03, 4.42], [0, 4.5]], 0, 0, 6);
  l.round(0xffffff, [[0.09, 3.4], [0.17, 3.95], [0.21, 3.98]], 0, 0, 6); for (let k = 0; k < 6; k++) { const a = k * tau / 6; w.bar(c, [Math.cos(a) * 0.09, 3.38, Math.sin(a) * 0.09], [Math.cos(a) * 0.215, 3.99, Math.sin(a) * 0.215], 0.018); }
  // The basket hangs from its arm on three chains.
  w.bar(c, [0, 2.9, 0], [0, 2.9, 0.56], 0.03).bar(c, [0, 2.68, 0], [0, 2.9, 0.26], 0.022).round(0x4a3a2a, [[0, 1.98], [0.2, 2.08], [0.27, 2.26]], 0, 0.5, 8).round(0x3f6b34, [[0.27, 2.24], [0.35, 2.3], [0.24, 2.46], [0, 2.52]], 0, 0.5, 8);
  for (let k = 0; k < 3; k++) { const a = k * tau / 3 + 0.4; w.bar(0x2a2f2e, [0, 2.89, 0.5], [Math.cos(a) * 0.27, 2.27, 0.5 + Math.sin(a) * 0.27], 0.012); } for (let k = 0; k < 13; k++) { const a = k * 2.4, r = 0.13 + 0.2 * hash(k, 7); w.box([0xc9365f, 0xe07f9b, 0xf0e4d0, 0x7d4aa0][k % 4], Math.cos(a) * r, 2.3 + 0.13 * hash(k, 8) - r * 0.2, 0.5 + Math.sin(a) * r, 0.08, 0.07, 0.08); }
}

/** Hamm Building, 1926: smooth buff brick with a pale cornice over a blue shop, and the record shop's signs at the corner. */
function hamm(b: Work, w: Work, g: Work, l: Work, to: (x: number, z: number, look: number) => void, door: Door) {
  const D = 15.6, L = 36.6, H = 10.35, belt = 5.05, side = (long: number, n: number, doors: number[]) => {
    const holes: Hole[] = row(n, long - (n > 5 ? 3.4 : 3.6)).map((x): Hole => [long / 2 + x - 0.55, long / 2 + x + 0.55, 6.15, 8.25]);
    b.wall(buff, 0, long, belt, H - 0.35, holes); for (const h of holes) { sash(w, g, h, 0xdcd6c6, [], [-0.5], { deep: 0.2, trim: 0, bar: 0.045, room: flat(h[0] + long) }); for (const s of sides) w.box(0xdcd6c6, s < 0 ? h[0] + 0.04 : h[1] - 0.04, h[2], 0.17, 0.08, 2.1, 0.08); w.box(0xdcd6c6, (h[0] + h[1]) / 2, h[3] - 0.08, 0.17, 1.1, 0.08, 0.08); w.box(terra, (h[0] + h[1]) / 2, h[2] - 0.16, -0.02, 1.42, 0.16, 0.34); b.box(buff - 0x0c0b0a, (h[0] + h[1]) / 2, h[3], -0.02, 1.36, 0.26, 0.06); if (hash(h[0] * 10, 4) > 0.5) w.box(0xe4ddcc, (h[0] + h[1]) / 2, h[3] - 0.85, 0.16, 1, 0.8, 0.01); }
    // Bands of brick at the ends, as if of large stones. They stay clear of the windows.
    for (const x of [0.52, long - 0.52]) for (let y = belt + 0.55; y < H - 1.4; y += 0.44) b.box(buff + 0x050504, x, y, -0.02, 1, 0.33, 0.1);
    // Belt, cornice and parapet.
    for (const [y, h, d] of [[belt - 0.3, 0.26, 0.3], [belt - 0.04, 0.14, 0.44], [belt + 0.1, 0.24, 0.22], [H - 1.35, 0.12, 0.2], [H - 0.72, 0.16, 0.42], [H - 0.56, 0.16, 0.74], [H - 0.4, 0.1, 0.9]]) w.box(terra, long / 2, y, 0.1 - d / 2, long + d * 1.5, h, d);
    for (const x of row(Math.round(long / 0.52), long - 0.3)) w.box(terra, long / 2 + x, H - 0.96, -0.13, 0.26, 0.24, 0.3);
    b.box(buff, long / 2, H - 0.3, 0.12, long, 0.85, 0.3); w.box(terra, long / 2, H + 0.55, 0.12, long + 0.1, 0.12, 0.42);
    // The shops: blue frames, plates of glass, small panes above. The record shop has the three bays by the corner.
    const bays = Math.round(long / 3.9), wide = long / bays; b.wall(0x7c705c, 0, long, -1.6, 0.06);
    for (let i = 0; i <= bays; i++) w.box(royal, Math.min(long - 0.2, Math.max(0.2, i * wide)), -1.2, -0.03, i % bays ? 0.24 : 0.4, belt + 0.9, 0.28);
    w.box(royal, long / 2, -1.2, 0.03, long, 1.72, 0.14).box(royal, long / 2, 3.02, -0.02, long, 0.32, 0.26).box(royal, long / 2, belt - 0.42, 0, long, 0.16, 0.2);
    for (let i = 0; i < bays; i++) {
      const at = long > 20 ? i : bays - 1 - i, room = at < 3 ? 3 : [4, 5, 5, 4][at % 4], a = i * wide + 0.1, e = (i + 1) * wide - 0.1; g.pane([a, e, 0.4, 3.1], 0.14, room, 0x4c5b5c).pane([a, e, 3.3, belt - 0.3], 0.14, 8, 0x4c5b5c); l.box(0xffffff, (i + 0.5) * wide, 2.86, -0.32, 0.5, 0.05, 0.12);
      for (let k = 1; k < 4; k++) { const x = (i + k / 4) * wide; w.box(royal, x, 3.3, 0.06, 0.09, belt - 3.6, 0.12); if (k === 2) w.box(royal, x, 0.5, 0.08, 0.07, 2.6, 0.09); }
    }
    for (const x of doors) door(x, 0, royal, 0x1f3a83, 3.02, long > 20 ? (x < 3 * wide ? 3 : 5) : 3);
  };
  to(HAMM[0], HAMM[1], 180 + TILT); side(L, 10, [5.6, 13.6, 21.6, 31.6]);
  const [cx, cz] = turned([0, D], 180 + TILT); to(HAMM[0] + cx, HAMM[1] + cz, 90 + TILT); side(D, 4, [5.4]);
  // The other two walls, the roof and what stands on it.
  const [ex, ez] = turned([L, 0], 180 + TILT); to(HAMM[0] + ex, HAMM[1] + ez, 270 + TILT); b.wall(buff - 0x141210, 0, D, -1.6, H + 0.5); const [fx, fz] = turned([L, D], 180 + TILT); to(HAMM[0] + fx, HAMM[1] + fz, TILT); b.wall(buff - 0x141210, 0, L, -1.6, H + 0.5);
  to(HAMM[0], HAMM[1], 180 + TILT); w.face(0x57534c, [0, H + 0.02, 0], [L, H + 0.02, 0], [L, H + 0.02, D], [0, H + 0.02, D]).box(0x8f9391, 12, H, 9, 2.2, 1.3, 1.6).box(0x7a7e7c, 24, H, 7, 1.4, 1, 1.4); b.box(buff - 0x141210, 30, H, 11, 1, 1.7, 0.8);
  // The corner: a blue pier, the two signs one above the other, and the pole of the flag.
  w.at(...SIGN, 135).stand(OWN); l.at(...SIGN, 135).stand(OWN); l.light = 0.9; const hex = (k: number, y: number, h: number): P2[] => [[-1.42 * k, y], [-1.1 * k, y + h / 2], [1.1 * k, y + h / 2], [1.42 * k, y], [1.1 * k, y - h / 2], [-1.1 * k, y - h / 2]];
  for (const [y, h, k, rim] of [[6.55, 1.16, 1, 0xa92a2c], [5.18, 1.3, 1.12, 0x4d5254]]) { w.plate(rim, hex(k, y, h), -0.14, 0.34); l.plate(0xffffff, hex(k * 0.93, y, h * 0.86), -0.17, 0.4); for (const x of row(15, 1.95 * k)) w.box(0xd3cfc0, x, y - h * 0.4, -0.18, 0.018, h * 0.8, 0.012); }
  l.light = 0.5; w.bar(0x3b4042, [0, 6.6, 0.2], [0, 6.6, 1.2], 0.1).bar(0x3b4042, [0, 5.2, 0.2], [0, 5.2, 1.2], 0.1).pipe(0xc9cccb, [0, 7.1, 0.02], [0, 9.95, 0.02], 0.035, 0.03, 7).bar(0x3b4042, [0, 7.9, 0.02], [0, 7.9, 1], 0.05).round(0xc7a13d, [[0, 9.93], [0.07, 10], [0, 10.08]], 0, 0.02, 7);
}

/** Campbell Building, 1911 and 1918: dark brick under a white coping that climbs into low gables, with white bays at both ends. */
function campbell(b: Work, w: Work, g: Work, l: Work, to: (x: number, z: number, look: number) => void, door: Door) {
  const { x0, x1, z0, z1 } = CAMP, L = x1 - x0, D = z1 - z0, belt = 4.55, eave = 8.35, mortar = 0xb7a893;
  /** The line of the parapet: a gable between two steps. */
  const crest = (a: number, z: number, high: number): P2[] => [[a, eave], [a + 0.6, eave], [a + 0.6, eave + 0.5], [(a + z) / 2, eave + 0.5 + high], [z - 0.6, eave + 0.5], [z - 0.6, eave], [z, eave]];
  const coping = (line: P2[]) => { for (let i = 1; i < line.length; i++) { const [p, q] = line[i - 1], [r, s] = line[i]; w.bar(ivory, [p, q + 0.07, 0.1], [r, s + 0.07, 0.1], 0.62, 0.24).bar(ivory, [p, q - 0.12, -0.02], [r, s - 0.12, -0.02], 0.34, 0.16); } };
  // The bricks of the parapet begin above the wall with its windows.
  const crown = (line: P2[]) => { for (let i = 1; i < line.length; i++) { const [p, q] = line[i - 1], [r, s] = line[i]; if (r - p > 0.01 && Math.max(q, s) > eave) for (const z of [0, 0.26]) b.face(brickRed, [p, eave, z], [r, eave, z], [r, s, z], [p, q, z]); } coping(line); };
  const window = (x: number, wide: number, n: number): Hole => { const h: Hole = [x - wide / 2, x + wide / 2, 5.25, 7.05]; sash(w, g, h, 0xd8d2c4, Array.from({ length: n - 1 }, (_, i) => -(i + 1) / n), wide < 1.2 ? [-0.5] : [], { deep: 0.16, trim: 0.07, out: -0.08, bar: 0.05, room: flat(x) }); b.box(0x643c31, x, 5.05, -0.02, wide + 0.3, 0.2, 0.14).box(0x643c31, x, 7.05, -0.01, wide + 0.3, 0.26, 0.08); return h; };
  const shops = (long: number, bays: number, doors: number[]) => {
    const wide = long / bays; b.wall(0x4a2a22, 0, long, -1.2, 0.4); w.box(0x54402f, long / 2, 3.35, 0.02, long, 1.2, 0.2); for (const x of row(Math.round(long / 0.22), long - 0.2)) w.box(0x6b5440, long / 2 + x, 3.45, -0.09, 0.07, 0.85, 0.03); w.box(mortar, long / 2, belt - 0.06, -0.03, long, 0.14, 0.3).box(0x3b2e24, long / 2, 3.2, -0.05, long, 0.18, 0.3);
    for (let i = 0; i <= bays; i++) b.box(0x5a352a, Math.min(long - 0.35, Math.max(0.35, i * wide)), -1.2, 0, 0.7, belt + 1.1, 0.34);
    for (let i = 0; i < bays; i++) {
      const x = (i + 0.5) * wide, shut = long > 20 && (i === 2 || i === 5), room = shut ? 0 : [4, 5, 4, 5, 7][i % 5]; g.pane([x - wide / 2 + 0.3, x + wide / 2 - 0.3, 0.35, 3.25], 0.2, room, 0x4c5b5c); w.box(0x3b2e24, x, -0.4, 0.1, wide - 0.6, 0.88, 0.24); for (const k of [-1, 0, 1]) w.box(0x3b2e24, x + k * wide * 0.27, 0.4, 0.14, 0.07, 2.9, 0.1);
      if (doors.includes(i)) door(x, CAMP.lift, 0x3b2e24, 0x4a2f22, 3.2, room); l.box(0xffffff, x, 3.02, -0.24, 0.6, 0.05, 0.14);
    }
  };
  // Along California Avenue: one wide gable with a round crest, two doors and an iron balcony.
  to(x0, z1, 270); b.wall(brickRed, 0, D, belt, eave, [window(1.9, 1.5, 2), window(4.1, 0.9, 1), window(5.8, 0.9, 1), window(8, 1.5, 2)]); crown(crest(0, D, 1.05)); shops(D, 3, [1]);
  for (let i = 0; i < 8; i++) { const a = i * pi / 8, c = a + pi / 8, m = D / 2, y = eave + 1.5; w.face(ivory, [m, y, -0.12], [m + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, -0.12], [m + Math.cos(c) * 0.62, y + Math.sin(c) * 0.62, -0.12]).face(ivory, [m + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, -0.12], [m + Math.cos(c) * 0.62, y + Math.sin(c) * 0.62, -0.12], [m + Math.cos(c) * 0.62, y + Math.sin(c) * 0.62, 0.4], [m + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, 0.4]); b.bar(brickRed, [m + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, -0.14], [m + Math.cos(c) * 0.4, y + Math.sin(c) * 0.4, -0.14], 0.05, 0.1); }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const x = D / 2 + (i - 4) * 0.62, y = 7.6 + j * 0.3; if (Math.abs(x - D / 2) < 3 - j * 0.7) b.box((i + j) % 2 ? 0x6a4134 : 0x43261e, x, y, -0.03, 0.5, 0.2, 0.06); }
  const iron = 0x1c1e1f; for (let i = 0; i < 19; i++) w.bar(iron, [3.3 + i * 0.185, 4.95, -0.85], [3.3 + i * 0.185, 5.85, -0.85], 0.022); for (const y of [4.95, 5.4, 5.85]) w.bar(iron, [3.3, y, -0.85], [6.63, y, -0.85], 0.04); for (const x of [3.3, 6.63]) for (const y of [4.95, 5.85]) w.bar(iron, [x, y, -0.85], [x, y, 0], 0.035); w.box(iron, 4.96, 4.88, -0.43, 3.4, 0.05, 0.86); for (const x of [3.6, 6.3]) w.bar(iron, [x, 4.9, -0.8], [x, 4.3, -0.02], 0.05);
  // Along Alaska Street: gables over the bays at both ends, a step in the middle, single windows between.
  to(x1, z1, 180); const e = 4.4, m = L / 2, ends = [2.15, L - 2.15], south = [...[[6.2, 2.1, 2], [9.2, 1.5, 2]].flatMap(([x, wide, n]) => [window(x, wide, n), window(L - x, wide, n)]), ...[-3.6, -1.8, 0, 1.8, 3.6].map((x) => window(m + x, 0.85, 1))];
  b.wall(brickRed, 0, L, belt, eave, south); crown(crest(0, e, 0.62)); crown(crest(L - e, L, 0.62)); coping([[e, eave], [m - 3.4, eave], [m - 3.4, eave + 0.42], [m - 1.4, eave + 0.42], [m - 1.4, eave + 0.8], [m + 1.4, eave + 0.8], [m + 1.4, eave + 0.42], [m + 3.4, eave + 0.42], [m + 3.4, eave], [L - e, eave]]); for (const z of [0, 0.26]) b.face(brickRed, [m - 3.4, eave, z], [m + 3.4, eave, z], [m + 3.4, eave + 0.42, z], [m - 3.4, eave + 0.42, z]).face(brickRed, [m - 1.4, eave + 0.42, z], [m + 1.4, eave + 0.42, z], [m + 1.4, eave + 0.8, z], [m - 1.4, eave + 0.8, z]);
  // The copper pipes come down beside the bays, on the brick piers between the shops, as far as the pavement.
  shops(L, 9, [1, 3, 5, 7]); const pier = L / 9; for (const x of [pier, L - pier]) { w.pipe(0x9a5a3d, [x, eave - 0.3, -0.27], [x, -0.6, -0.27], 0.055, 0.055, 7).box(0x9a5a3d, x, eave - 0.35, -0.2, 0.28, 0.32, 0.26); for (const y of [0.7, 2.5, 4.75, 6.4]) w.box(0x7d4930, x, y, -0.2, 0.17, 0.05, 0.16); }
  for (const x of ends) {
    const p: P2[] = [[x - 1.35, 0], [x - 0.85, -0.85], [x + 0.85, -0.85], [x + 1.35, 0]], q = p.map(([a, c]): P2 => [x + (a - x) * 0.7, c * 0.45]); w.prism(ivory, p, 4.95, 5.35).prism(ivory, q, 4.62, 4.95, p).prism(ivory, p.map(([a, c]): P2 => [x + (a - x) * 1.1, c * 1.14]), 7.02, 7.34);
    const pane = p.map(([a, c]): P2 => [x + (a - x) * 0.96, c * 0.96]).reverse(), room = flat(x) || 1; for (let i = 1; i < 4; i++) { const [a, c] = pane[i - 1], [d, f] = pane[i]; g.glaze(0x5a6868, [[a, 5.35, c], [d, 5.35, f], [d, 7.02, f], [a, 7.02, c]], room); }
    for (const [a, c] of [...p, [x, -0.85] as P2]) w.box(ivory, a, 5.3, c, a === x ? 0.1 : 0.17, 1.8, 0.17); for (const s of sides) { const u: P3 = [x + s * 1.1, 5.9, -0.42]; w.bar(ivory, [u[0] - s * 0.25, 6.2, -0.85], [u[0] + s * 0.25, 6.2, 0], 0.05); }
  }
  // The green awning, with its number. It begins beside the pipe.
  const A = 3.65, out = -1.7, a0 = pier + 0.4, a1 = L - 2 * pier - 0.4; w.sheet(green, [[a0, A + 0.55, -0.1], [a1, A + 0.55, -0.1], [a1, A - 0.75, out], [a0, A - 0.75, out]], 0.04).box(green, (a0 + a1) / 2, A - 1.12, out, a1 - a0, 0.38, 0.03); for (const x of [a0, a1]) w.face(green, [x, A + 0.55, -0.1], [x, A - 0.75, out], [x, A - 0.75, -0.1]);
  for (let i = 1; i < 11; i++) w.bar(0x2a6b52, [a0 + (a1 - a0) * i / 11, A + 0.57, -0.1], [a0 + (a1 - a0) * i / 11, A - 0.73, out], 0.03); const n = x1 - 25.4; w.face(ivory, [n - 1.9, A - 0.74, out - 0.03], [n + 1.9, A - 0.74, out - 0.03], [n, A + 0.62, out - 0.03]); for (const s of sides) w.face(green, [n + s * 1.9, A - 0.74, out - 0.03], [n, A + 0.62, out - 0.03], [n, A + 0.62, -0.1]);
  // The backs and the roof.
  to(x1, z0, 90); b.wall(0x4a2a23, 0, D, -1.2, eave); to(x0, z0, 0); b.wall(0x4a2a23, 0, L, -1.2, eave); to(0, 0, 0); w.face(0x56524b, [x0, eave - 0.35, z0], [x1, eave - 0.35, z0], [x1, eave - 0.35, z1], [x0, eave - 0.35, z1]).box(0x8f9391, 24, eave - 0.35, -15, 2, 1.2, 1.4).box(0x8f9391, 38, eave - 0.35, -14, 1.5, 1, 1.5); b.box(0x4a2a23, 31, eave - 0.35, -18, 0.9, 1.6, 0.7);
}
const CORNER = ([[-11.2, -9.6, 40, ['talk', 'standR']], [-10.5, -10.3, 250, ['drink', 'standL']], [-11.8, -10.8, 110, ['talk', 'clasp']], [-11.7, -18.6, 180, ['snap', 'standL']], [9.6, -10.6, 150, ['read', 'standR']], [9.3, -16.3, 200, ['pockets', 'talk']], [9.9, -15.6, 20, ['talk', 'standL']]] as Stay[]).map(([x, z, way, ...rest]): Stay => [-x, -z, way + 180, ...rest]);

const shore = folk(SEACREST, SHORE);
const PLACE = { sea: [47.5894, -122.3802], cross: [47.56111, -122.386774] } as const;
const pen = (a: P2, b: P2): P2[] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = -(b[1] - a[1]) / l * 0.1, z = (b[0] - a[0]) / l * 0.1; return [[a[0] - x, a[1] - z], [b[0] - x, b[1] - z], [b[0] + x, b[1] + z], [a[0] + x, a[1] + z]]; };
const fences = (line: P2[]) => line.slice(1).map((p, i) => pen(line[i], p));

export const westSeattle: Landmark[] = [
  { name: 'Alki Bathhouse', lat: 47.579696, lon: -122.409636, look: BATH, clear: 14, build: bathhouse, body: [rect(20.3, 15.1, 0, 1.1), rect(0.8, 0.8, -4.3, -8.55), rect(0.8, 0.8, 4.3, -8.55), rect(WIDE + 0.2, 9.3, -SIDE - WIDE / 2, 5.4), rect(WIDE + 0.2, 16.3, SIDE + WIDE / 2, 1.9), rect(20, 1.5, 0, 9.3)], move: (o, _, night) => evening(o, night), visit: folk(BATH, PORCH),
    fit(o, land) { const y = [-9, 0, 9].map((x) => { const [a, b] = turned([x, -9.8], BATH); return land(o.position.x + a, o.position.z + b); }).filter((v): v is number => v !== null); if (y.length) o.position.y = Math.max(...y) + 0.02; settle(o, land, BATH); } },
  { name: 'Alki Beach Volleyball', lat: 47.581802, lon: -122.4047057, look: COURT, build: courts, body: [...FIRES.map(([x, z]) => rect(1.5, 1.5, x, z)), ...COURTS.map((x) => rect(0.3, 10.2, x, 0)), ...POLES.flatMap((x) => sides.map((s) => rect(0.3, 0.3, x, s * 5)))], move: rally, visit: folk(COURT, BEACH, player),
    fit(o, land) { const { read } = settle(o, land, COURT); o.getObjectByName('ball')!.userData.y = RALLY.map((_, j) => (read(...touch(j)) ?? o.position.y) - o.position.y); } },
  { name: 'Seacrest Boathouse and Water Taxi', lat: PLACE.sea[0], lon: PLACE.sea[1], look: SEACREST, spots: [[-25, 20, 8]], build: seacrest,
    visit(o, time, night, x, z, world, sound) {
      if (o.userData.world !== world) world.walkways.push((X, Z) => { const [u, v] = turned([X - o.position.x, Z - o.position.z], -SEACREST); return Math.abs(u) < 32 && DECKS.some(([a, b, c, d]) => u > a && u < b && v > c && v < d) ? world.land(X, Z) + PLANK : undefined; });
      sweep(o, world); return shore(o, time, night, x, z, world, sound);
    },
    body: [rect(9.3, 9.3, -25.05, 8.55), rect(11.6, 13.6, -25.2, 19.9), rect(9.3, 9.8, -25.45, 31.5), rect(4.4, 4.6, ...RACK), ...PIER.flatMap(fences), pen([-12.6, TOP + 0.3], [-9.3, TOP + 0.3])],
    move(o, time, night) { evening(o, night, 1.7, 0.1); const b = o.getObjectByName('boat')!; b.position.y = b.userData.y + 0.045 * Math.sin(time * 0.9); b.rotation.set(0.006 * Math.sin(time * 0.7), 0, 0.012 * Math.sin(time * 1.1 + 1)); },
    fit(o, land) { const { level } = settle(o, land, SEACREST); o.getObjectByName('boat')!.userData.y = o.userData.sea = level([BAY[0], BAY[1], SEA], o.userData.sea ?? LOW); } },
  { name: 'West Seattle Junction', lat: PLACE.cross[0], lon: PLACE.cross[1], look: 180, spots: [[31.9, 19.2, 7], [-CAMP.x0 - 17.9, 15, 5]], build: junction, visit: folk(180, CORNER), frontage: { width: 30, noParking: 12 },
    body: [[HAMM, ...[[36.6, 0], [36.6, 15.6], [0, 15.6]].map(([x, z]): P2 => { const [a, b] = turned([x, z], 180 + TILT); return [HAMM[0] + a, HAMM[1] + b]; })], [[CAMP.x0, CAMP.z0], [CAMP.x1, CAMP.z0], [CAMP.x1, CAMP.z1], [CAMP.x0, CAMP.z1]]].map((r) => (r as P2[]).map(([x, z]): P2 => [-x, -z])),
    move(o, time, night) { evening(o, night, 1.5, 0.1); const f = o.getObjectByName('flag')!; f.rotation.y = pi - 0.5 + 0.22 * Math.sin(time * 0.8) + 0.08 * Math.sin(time * 2.7); f.scale.z = 1 + 0.7 * Math.sin(time * 3.1); }, fit: (o, land) => { settle(o, land, 180); } },
];
