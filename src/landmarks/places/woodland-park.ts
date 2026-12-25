import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { Act, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { waterMaterial } from '../../scene/water';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { flood, group, lights, type Made, made, ngon, type P2, type P3, rect, shine } from '../kit';

// Woodland Park: the Rose Garden, the west and south gates of the zoo and the pavilion of the old carousel.
// All numbers are metres east and south of one point beside the garden, outlines and paths as OpenStreetMap shows them.
const LAT = 47.6655, LON = -122.35, EAST = 1 / 74968, SOUTH = -1 / 111319;
const pi = Math.PI, tau = pi * 2, rad = pi / 180, sides = [-1, 1], iron = 0x24282c, steel = 0x262c38;
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);
const some = <T,>(list: readonly T[], a: number, b = 0) => list[Math.floor(hash(Math.round(a * 97), Math.round(b * 89), 7) * list.length)];

type RGB = [number, number, number];
const tones = new Map<number, RGB>(), ink = new THREE.Color();
const tone = (c: number) => { let t = tones.get(c); if (!t) { ink.set(c); tones.set(c, (t = [ink.r, ink.g, ink.b])); } return t; };

/** Collects flat faces. Each corner knows the spot of ground that carries it: its own, or the foot of the thing it belongs to. */
class Pile {
  p: number[] = []; c: number[] = []; n: number[] = []; uv: number[] = []; feet: number[] = []; i: number[] = [];
  private x = 0; private y = 0; private z = 0; private u = 1; private v = 0; /** All that follows stands level on this spot. */ foot: P2 | null = null;
  /** A frame of its own: moved, and with -z looking to a compass bearing. */
  at(x = 0, z = 0, look = 0, y = 0) { this.x = x; this.y = y; this.z = z; this.u = Math.cos(look * rad); this.v = Math.sin(look * rad); return this; }
  private put(q: P3, [r, g, b]: RGB) { const x = this.x + q[0] * this.u - q[2] * this.v, z = this.z + q[0] * this.v + q[2] * this.u; this.p.push(x, this.y + q[1], z); this.c.push(r, g, b); this.feet.push(this.foot?.[0] ?? x, this.foot?.[1] ?? z); }
  /** One colour, or one for each corner. */
  face(c: number | number[], ...q: P3[]) { const t = typeof c === 'number' ? tone(c) : null, on = (i: number) => this.put(q[i], t ?? tone((c as number[])[i])); for (let i = 2; i < q.length; i++) { on(0); on(i - 1); on(i); } return this; }
  box(c: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bottom = true) {
    const a: P3 = [x0, y0, z0], b: P3 = [x1, y0, z0], d: P3 = [x1, y0, z1], e: P3 = [x0, y0, z1], f: P3 = [x0, y1, z0], g: P3 = [x1, y1, z0], h: P3 = [x1, y1, z1], i: P3 = [x0, y1, z1];
    this.face(c, a, f, g, b).face(c, b, g, h, d).face(c, d, h, i, e).face(c, e, i, f, a).face(c, f, i, h, g); return bottom ? this.face(c, a, b, d, e) : this;
  }
  /** Stands on y, with its middle at x, z. */
  block(c: number, x: number, y: number, z: number, w: number, h: number, d: number) { return this.box(c, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2); }
  /** A bar between two points, thinner or thicker at its end. */
  beam(c: number, a: P3, b: P3, r: number, s = r, n = 4) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    const on = (p: P3, k: number, q: number): P3 => { const m = Math.cos(((k + 0.5) / n) * tau) * q, l = Math.sin(((k + 0.5) / n) * tau) * q; return [p[0] + u.x * m + v.x * l, p[1] + u.y * m + v.y * l, p[2] + u.z * m + v.z * l]; };
    for (let k = 0; k < n; k++) this.face(c, on(a, k, r), on(a, k + 1, r), on(b, k + 1, s), on(b, k, s)); return this;
  }
  /** What a lathe makes: pairs of radius and height. */
  turned(c: number, line: P2[], x = 0, z = 0, n = 12, turn = 0) {
    const on = ([r, y]: P2, k: number): P3 => [x + Math.cos(turn + (k / n) * tau) * r, y, z + Math.sin(turn + (k / n) * tau) * r];
    for (let i = 1; i < line.length; i++) for (let k = 0; k < n; k++) { const a = on(line[i - 1], k), b = on(line[i - 1], k + 1), d = on(line[i], k + 1), e = on(line[i], k); if (line[i][0] < 1e-3) this.face(c, a, b, d); else if (line[i - 1][0] < 1e-3) this.face(c, a, d, e); else this.face(c, a, b, d, e); }
    return this;
  }
  /** From one outline to another of as many points, higher up. */
  skirt(c: number, a: P2[], y0: number, b: P2[], y1: number) { a.forEach(([x, z], i) => { const j = (i + 1) % a.length; this.face(c, [x, y0, z], [a[j][0], y0, a[j][1]], [b[j][0], y1, b[j][1]], [b[i][0], y1, b[i][1]]); }); return this; }
  /** A level sheet, cut fine enough to follow the ground if it has to. */
  sheet(c: number, ring: P2[], y: number, most = 1e3) {
    const cut = (a: P2, b: P2, d: P2) => {
      const l = [[a, b, d], [b, d, a], [d, a, b]].map((q) => ({ q, l: Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) })).sort((p, q) => q.l - p.l)[0];
      if (l.l < most) { this.face(c, [a[0], y, a[1]], [b[0], y, b[1]], [d[0], y, d[1]]); return; }
      const [e, f, g] = l.q, m: P2 = [(e[0] + f[0]) / 2, (e[1] + f[1]) / 2]; cut(e, m, g); cut(m, f, g);
    };
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) cut(ring[i], ring[j], ring[k]);
    return this;
  }
  /** A picture on a card, seen from the side that out points to. */
  card([x, y, z]: P3, [ax, ay, az]: P3, [wx, wy, wz]: P3, out: P3, [u0, v0, u1, v1]: number[], c: number) {
    const t = tone(c), i = this.p.length / 3, turn = (wy * az - wz * ay) * out[0] + (wz * ax - wx * az) * out[1] + (wx * ay - wy * ax) * out[2] > 0; if (turn) this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.i.push(i, i + 2, i + 1, i, i + 3, i + 2);
    this.corner(x - wx, y - wy, z - wz, t, out, u0, v0); this.corner(x + wx, y + wy, z + wz, t, out, u1, v0); this.corner(x + ax + wx, y + ay + wy, z + az + wz, t, out, u1, v1); this.corner(x + ax - wx, y + ay - wy, z + az - wz, t, out, u0, v1);
  }
  /** A picture on four corners, two below and two above. Each corner has a light of its own, so that it rolls over a plant instead of breaking at the edge of the picture. */
  leaf(q: P3[], n: P3[], [u0, v0, u1, v1]: number[], c: number, low = 1, top = 1) {
    const [r, g, b] = tone(c), i = this.p.length / 3, [a, d, e, f] = q, ax = d[0] - a[0], ay = d[1] - a[1], az = d[2] - a[2], bx = f[0] - a[0] + e[0] - d[0], by = f[1] - a[1] + e[1] - d[1], bz = f[2] - a[2] + e[2] - d[2];
    const turn = (ay * bz - az * by) * (n[0][0] + n[1][0] + n[2][0]) + (az * bx - ax * bz) * (n[0][1] + n[1][1] + n[2][1]) + (ax * by - ay * bx) * (n[0][2] + n[1][2] + n[2][2]) > 0;
    if (turn) this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.i.push(i, i + 2, i + 1, i, i + 3, i + 2);
    const lower: RGB = [r * low, g * low, b * low], upper: RGB = [r * top, g * top, b * top];
    this.corner(...a, lower, n[0], u0, v0); this.corner(...d, lower, n[1], u1, v0); this.corner(...e, upper, n[2], u1, v1); this.corner(...f, upper, n[3], u0, v1);
  }
  private corner(x: number, y: number, z: number, t: RGB, out: P3, u: number, v: number) {
    const a = this.x + x * this.u - z * this.v, b = this.z + x * this.v + z * this.u; this.p.push(a, this.y + y, b); this.c.push(t[0], t[1], t[2]); this.n.push(out[0], out[1], out[2]); this.uv.push(u, v); if (this.foot) this.feet.push(this.foot[0], this.foot[1]); else this.feet.push(a, b);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), put = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    put('position', this.p, 3); put('color', this.c, 3); if (this.uv.length) { put('normal', this.n, 3); put('uv', this.uv, 2); g.setIndex(this.i); } else g.computeVertexNormals();
    g.userData.feet = this.feet; return g;
  }
  /** Takes in the faces of another one, which then need no mesh of their own. */
  and(q: Pile) { this.p = this.p.concat(q.p); this.c = this.c.concat(q.c); this.feet = this.feet.concat(q.feet); return this; }
  of(what: Made) { const m = made([this.geometry()], what); m.geometry.userData.feet = this.feet; return m; }
  lit(colour: number) { return lights([this.geometry()], colour); }
}

/** Everything keeps the numbers of the map. The model stands at its middle, and only its front is turned to -z. */
function placed(middle: P2, look: number, ...o: THREE.Object3D[]) { const g = group(...o), t = group(g); g.position.set(-middle[0], 0, -middle[1]); t.rotation.y = look * rad; return group(t); }
const home = ([x, z]: P2) => ({ lat: LAT + z * SOUTH, lon: LON + x * EAST });
const seen = ([x, z]: P2, [a, b]: P2, look: number): P2 => { const c = Math.cos(look * rad), s = Math.sin(look * rad), u = x - a, v = z - b; return [u * c + v * s, v * c - u * s]; };
const bodies = (middle: P2, look: number, list: P2[][]) => list.map((r) => r.map((p) => seen(p, middle, look)));
const holes = (middle: P2, look: number, list: P3[]): P3[] => list.map(([x, z, r]) => [...seen([x, z], middle, look), r]);
/** A thin wall that nobody rides through. */
const barrier = ([a, b]: P2, [c, d]: P2, w = 0.12): P2[] => { const l = Math.hypot(c - a, d - b) || 1, x = (-(d - b) / l) * w, z = ((c - a) / l) * w; return [[a - x, b - z], [c - x, d - z], [c + x, d + z], [a + x, b + z]]; };

/** Plain names, and all lamps of the place, in one mesh that glows at night. The last line of the picture is the colour of the lamps. Each name: the words, their colour, height of the letters, the middle, the bearing they face, and the foot if it stands on one. */
function names(lamps: Pile, warm: string, list: [string, string, number, P3, number, P2?][]) {
  const k = document.createElement('canvas'), n = list.length + 1, g = k.getContext('2d')!; k.width = 1024; k.height = 128 * n; g.fillStyle = warm; g.fillRect(0, 128 * n - 128, 1024, 128);
  const parts = new Pile(); g.textBaseline = 'middle';
  list.forEach(([text, colour, high, [x, y, z], look, foot], i) => {
    g.font = '600 96px "Helvetica Neue", Arial, sans-serif'; const w = Math.min(1000, g.measureText(text).width + 8); g.fillStyle = colour; g.fillText(text, 4, 128 * i + 68, 992);
    const h = (high / 0.54) * 0.92, half = (w / 118) * h * 0.5; parts.foot = foot ?? null; parts.at(x, z, look, y); parts.card([0, -h / 2, 0], [0, h, 0], [-half, 0, 0], [0, 0, -1], [0, 1 - (i + 0.96) / n, w / 1024, 1 - (i + 0.04) / n], 0xffffff);
    // A card does not turn its own light, so give it the way it faces.
    const from = parts.n.length - 12; for (let q = from; q < parts.n.length; q += 3) { parts.n[q] = Math.sin(look * rad); parts.n[q + 2] = -Math.cos(look * rad); }
  });
  const from = parts.p.length / 3, bulbs = lamps.geometry().attributes.normal; for (let i = 0; i < bulbs.count; i++) { parts.i.push(from + i); parts.n.push(bulbs.getX(i), bulbs.getY(i), bulbs.getZ(i)); parts.uv.push(0.5, 0.5 / n); }
  parts.p = parts.p.concat(lamps.p); parts.c = parts.c.concat(lamps.c); parts.feet = parts.feet.concat(lamps.feet);
  const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const o = new THREE.Mesh(parts.geometry(), new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0, vertexColors: true })); o.userData.lamp = true; return o;
}

/** People who are here for a while: where they stand or sit, the bearing they look to, what they do in turn, and how high they are above the ground. */
type Stay = [number, number, number, Doing[], number?];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
function folk(middle: P2, stays: Stay[]): NonNullable<Landmark['visit']> {
  return (o, _time, night, _x, _z, world: World) => {
    o.userData.night = night; if (o.userData.world === world) return false;
    o.userData.world = world; const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = []; world.bystanders.push(mine);
    mine.show = (dt, { crowd, chill }, me) => {
      const x0 = o.position.x - middle[0], z0 = o.position.z - middle[1], mx = me.x - x0, mz = me.z - z0; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z;
      if (!crowd.cast.length || !o.visible || Math.hypot(mx - middle[0], mz - middle[1]) > 150) return;
      if (!all.length) stays.forEach((stay, i) => { const d = unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill), act = new Act(hash(i, 11)); if (stay[3][0].startsWith('sit')) d.kit &= ~(bit('pack') | bit('purse')); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 }); });
      for (const q of all) {
        const [x, z, look, ways, up = 0] = q.stay, away = Math.hypot(x - mx, z - mz); if (away > 110) continue;
        q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(ways[Math.floor(Math.random() * ways.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
        if (away < 6) mine.bodies.push(x + x0, z + z0, 0.26);
        crowd.put(q.dress, q.act, x + x0, world.land(x + x0, z + z0) + 0.06 + up, z + z0, look * rad, away, q.look, HOLDS[q.act.doing] ?? 0);
      }
    };
    return false;
  };
}

// ---- The Rose Garden ----

const GARDEN: P2 = [52.7, -34], ROUND: P2 = [52.65, -48.85], POOL = { x: 53, z: -69.6, w: 4.3, d: 10.8 }, BOWER: P2 = [83.45, -48.3];
/** What is painted for the plants: a bush of shoots, leaves without gaps, a round tuft from above, and eight different handfuls of roses. */
const SHOOT = [0.01, 0.505, 0.49, 0.99], DENSE = [0.515, 0.51, 0.985, 0.74], TUFTS = [[0.505, 0.755, 0.745, 0.995], [0.755, 0.755, 0.995, 0.995]], ROSES = Array.from({ length: 8 }, (_, i) => [(i % 4) / 4 + 0.004, (i >> 2) / 4 + 0.004, (i % 4) / 4 + 0.246, (i >> 2) / 4 + 0.246]);
function leafy() {
  const k = document.createElement('canvas'), g = k.getContext('2d')!; k.width = k.height = 1024;
  // A trace of colour in the gaps, or the plants would turn black in the distance.
  g.fillStyle = 'rgba(58,82,38,.07)'; g.fillRect(0, 0, 1024, 512); g.fillStyle = 'rgba(190,180,172,.07)'; g.fillRect(0, 512, 1024, 512);
  /** deep: 0 in the dark inside of the plant, 1 outside in the light. */
  const leaf = (x: number, y: number, a: number, l: number, i: number, deep: number) => {
    const h = 100 + 30 * hash(i, 1), light = 7 + 17 * deep + 9 * hash(i, 2), young = deep > 0.8 && hash(i, 3) < 0.08, c = Math.cos(a) * l, s = Math.sin(a) * l;
    g.fillStyle = young ? `hsl(${16 + 24 * hash(i, 4)},34%,${light + 4}%)` : `hsl(${h},${28 + 14 * hash(i, 5)}%,${light}%)`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + c * 0.4 + s * 0.46, y + s * 0.4 - c * 0.46, x + c, y + s); g.quadraticCurveTo(x + c * 0.4 - s * 0.46, y + s * 0.4 + c * 0.46, x, y); g.fill();
    if (deep < 0.4) return; g.strokeStyle = `hsla(${h},26%,${light + 12}%,.7)`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + c * 0.06, y + s * 0.06); g.lineTo(x + c * 0.9, y + s * 0.9); g.stroke();
  };
  /** Five leaves on one stalk. */
  const spray = (x: number, y: number, a: number, l: number, i: number, deep: number) => { const u = Math.cos(a), v = Math.sin(a); for (let j = 0; j < 5; j++) { const m = j === 4 ? 0 : j % 2 ? 1 : -1, d = (j === 4 ? 1.1 : 0.3 + (j >> 1) * 0.5) * l; leaf(x + u * d, y + v * d, a + m * 0.95, l * (0.85 + 0.4 * hash(i, j)), i * 5 + j, deep); } };
  // Stems that fan out from one foot, with the dark leaves behind and the light ones in front.
  const stems = Array.from({ length: 11 }, (_, s) => { const w = (s - 5) / 5 + 0.12 * (hash(s, 7) - 0.5), tall = (350 + 135 * hash(s, 8)) * (1 - 0.34 * w * w), foot = 256 + w * 70; return { s, w, at: (t: number): P2 => [foot + w * 150 * Math.sin(t * 1.3), 508 - tall * t] }; });
  for (const { s, w, at } of stems) { g.strokeStyle = s % 3 ? '#3f4f26' : '#5a4028'; g.lineWidth = 6; g.beginPath(); g.moveTo(...at(0)); g.quadraticCurveTo(...at(0.5), at(0.94)[0] + 8 * w, at(0.94)[1]); g.stroke(); }
  for (let layer = 0; layer < 3; layer++) for (const { s, w, at } of stems) for (let i = 0; i < 6; i++) { const t = 0.1 + 0.16 * i + 0.05 * layer, [x, y] = at(Math.min(t, 0.97)); spray(x, y, -pi / 2 + ((i + s + layer) % 2 ? 1 : -1) * (0.5 + 0.9 * hash(i, s, layer)) + w * 0.5, 27 + 5 * layer, s * 90 + i * 9 + layer * 1300, layer / 2); }
  // Clipped plants: small leaves on a quarter of the picture, then its reflection.
  g.fillStyle = '#1d2f17'; g.fillRect(512, 256, 512, 256); g.save(); g.beginPath(); g.rect(512, 256, 256, 256); g.clip();
  for (let k = 0; k < 14; k++) {
    g.fillStyle = `hsl(${104 + 22 * hash(k, 20)},${30 + 10 * hash(k, 19)}%,${11 + k * 1.35}%)`; g.beginPath();
    for (let i = 0; i < 190; i++) { const x = 508 + 256 * hash(i, 21, k), y = 254 + 256 * hash(i, 22, k), a = tau * hash(i, 23, k), l = 9 + 5 * hash(i, 24, k), c = Math.cos(a) * l, s = Math.sin(a) * l; g.moveTo(x, y); g.quadraticCurveTo(x + c * 0.45 + s * 0.4, y + s * 0.45 - c * 0.4, x + c, y + s); g.quadraticCurveTo(x + c * 0.45 - s * 0.4, y + s * 0.45 + c * 0.4, x, y); }
    g.fill();
  }
  g.restore(); g.save(); g.translate(1536, 0); g.scale(-1, 1); g.drawImage(k, 512, 256, 256, 256, 512, 256, 256, 256); g.restore();
  for (let q = 0; q < 2; q++) for (let i = 40; i > 0; i--) { const a = i * 2.4 + q, d = 13 * Math.sqrt(i) + 10 * hash(i, q); spray(640 + q * 256 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (hash(i, 30 + q) - 0.5) * 1.4, 17, i * 5 + q * 300 + 5000, i > 26 ? 0.2 : i > 12 ? 0.65 : 1); }
  /** A rose seen from above: a few broad petals that lie over each other, and a dark heart. */
  const rose = (x: number, y: number, r: number, i: number) => {
    const from = tau * hash(i, 1); g.shadowColor = 'rgba(46,26,18,.6)';
    for (const [n, R, wide, turn] of [[5, 1, 0.56, 0], [5, 0.76, 0.44, 0.6], [4, 0.52, 0.32, 1.1]]) for (let j = 0; j < n; j++) {
      const a = from + turn + ((j + 0.3 * hash(i, j)) / n) * tau, l = 94 - 7 * hash(i * 9 + j, n) - (1 - R) * 12, q = r * R, f = g.createRadialGradient(x, y, q * 0.15, x, y, q);
      f.addColorStop(0, `hsl(24,10%,${l - 46}%)`); f.addColorStop(0.55, `hsl(34,9%,${l - 13}%)`); f.addColorStop(0.92, `hsl(44,10%,${l}%)`); f.addColorStop(1, `hsl(38,9%,${l - 9}%)`);
      g.shadowBlur = r * 0.2; g.fillStyle = f; g.beginPath(); g.ellipse(x + Math.cos(a) * q * 0.52, y + Math.sin(a) * q * 0.52, q * 0.48, r * wide, a, 0, tau); g.fill();
    }
    g.shadowBlur = 0; g.fillStyle = 'hsl(20,12%,44%)'; g.beginPath(); g.ellipse(x, y, r * 0.2, r * 0.17, from, 0, tau); g.fill(); g.strokeStyle = 'hsl(36,10%,80%)'; g.lineWidth = r * 0.055; for (const [R, a] of [[0.24, 0], [0.13, 2.6]]) { g.beginPath(); g.arc(x, y, r * R, from + a, from + a + 3.6); g.stroke(); }
  };
  for (let c = 0; c < 8; c++) {
    const x = 128 + (c % 4) * 256, y = 896 - (c >> 2) * 256, n = [3, 5, 4, 6, 4, 5, 3, 6][c], r = [50, 38, 44, 36, 42, 39, 47, 34][c];
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + c; spray(x + Math.cos(a) * 44, y + Math.sin(a) * 44, a, 21, i + c * 17 + 9000, 0.55); }
    // The last one lies in the middle, or leaning over the others.
    for (let i = 0; i < n; i++) { const mid = i === n - 1, a = (i / (n - 1)) * tau + c * 1.7 + 0.6 * hash(i, c), d = mid ? 10 : r * (1.25 + 0.4 * hash(c, i, 4)); rose(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (mid ? 1 : 0.7 + 0.3 * hash(c, i, 5)), c * 11 + i); }
  }
  const map = new THREE.CanvasTexture(k); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return map;
}
const crimson = 0xa00818, deep = 0x68040f, coral = 0xe24a30, pink = 0xda4a86, blush = 0xf4a8b8, yellow = 0xf2b200, apricot = 0xea7c26, white = 0xfdf8ee, magenta = 0xa00850, orange = 0xdc3e00, lilac = 0x9a72bc;
const KINDS = [crimson, pink, yellow, white, coral, magenta, apricot, blush, crimson, orange, lilac, deep, pink, yellow];
const greens = [0xffffff, 0xe6f0da, 0xc6dab6, 0xf0e8d0], swap = ([a, b, c, d]: number[]) => [c, b, a, d];
/** A bush: shoots that cross in the middle and lean out, tufts on top, and small handfuls of roses close to the leaves. No two have the same height, width or lean. */
function bush(l: Pile, x: number, z: number, r: number, h: number, bloom: number, y = 0, full = 6, shoots = 4) {
  const seed = Math.round(x * 71 + z * 37), turn = hash(seed, 1) * tau, g = some(greens, seed), leggy = hash(seed, 2) < 0.15; l.foot = [x, z]; if (leggy) { h *= 1.3; r *= 0.8; }
  /** The light at a point: outwards from the middle, and more from above the higher it is. */
  const out = (a: number, b: number, c: number): P3 => { const u = (a - x) / r, v = 0.5 + (b - y) / h, w = (c - z) / r, m = 1 / Math.sqrt(u * u + v * v + w * w); return [u * m, v * m, w * m]; };
  for (let i = 0; i < shoots; i++) {
    const a = turn + (i / shoots) * tau + 0.35 * hash(i, seed), c = Math.cos(a), s = Math.sin(a), k = h * (0.8 + 0.42 * hash(i, seed, 1)), w = r * (0.72 + 0.2 * hash(i, seed, 2)), q = r * (0.5 + 0.12 * hash(i, seed, 10)), t = r * (0.66 - 0.46 * hash(i, seed, 3)), m = w * (0.95 + 0.25 * hash(i, seed, 4));
    const p: P3[] = [[x + c * q + s * w, y - 0.04, z + s * q - c * w], [x + c * q - s * w, y - 0.04, z + s * q + c * w], [x + c * t - s * m, y + k, z + s * t + c * m], [x + c * t + s * m, y + k, z + s * t - c * m]];
    l.leaf(p, p.map(([u, v, o]) => out(u, v, o)), i % 2 ? SHOOT : swap(SHOOT), g, 0.5, 0.92 + 0.2 * hash(i, seed, 5));
  }
  for (let i = 0; i < 1; i++) {
    const a = turn + i * pi + 0.7, c = Math.cos(a), s = Math.sin(a), q = r * 0.1, w = r * 0.82, b = h * (0.62 + 0.16 * hash(i, seed, 6)), e = h * 0.13, p: P3[] = [[x + c * (q + w) + s * w, y + b - e, z + s * (q + w) - c * w], [x + c * (q + w) - s * w, y + b - e, z + s * (q + w) + c * w], [x + c * (q - w) - s * w, y + b + e, z + s * (q - w) + c * w], [x + c * (q - w) + s * w, y + b + e, z + s * (q - w) - c * w]];
    l.leaf(p, p.map(([u, v, o]) => out(u, v + h * 0.3, o)), TUFTS[(seed + i) & 1], g, 0.95, 1);
  }
  for (let i = 0; i < full; i++) {
    const a = i * 2.4 + turn, up = i ? 0.42 + 0.5 * hash(i, seed, 7) : 0.94, f = Math.sqrt(1 - up * up * 0.9) * r * 0.95, c = Math.cos(a), s = Math.sin(a), w = 0.14 + 0.09 * hash(i, seed, 8), n = out(x + c * f, y + h * (up - 0.05), z + s * f), t = 0.35 + 0.5 * up * up, e = Math.sqrt(1 - t * t), X = x + c * f, Y = y + h * (0.1 + 0.9 * up), Z = z + s * f;
    const at = (u: number, v: number): P3 => [X - c * t * v * w - s * u * w, Y + e * v * w, Z - s * t * v * w + c * u * w]; l.leaf([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [n, n, n, n], ROSES[(seed + i * 3) & 7], bloom, 0.74 + 0.2 * hash(i, seed, 9), 0.9 + 0.26 * hash(i, seed, 9));
  }
}
/** A plant clipped to a round cone, as the garden has had them since its first years. */
function cone(l: Pile, x: number, z: number, r: number, h: number) {
  l.foot = [x, z]; const N = 8, line: P2[] = [[0.8, -0.03], [1, 0.2], [0.84, 0.5], [0.52, 0.8], [0.02, 1]], turn = hash(Math.round(x * 9), Math.round(z * 9)) * tau;
  const at = (k: number, i: number): P3 => { const a = turn + (k / N) * tau, q = line[i][0] * r * (0.95 + 0.1 * hash(k % N, i, Math.round(x))); return [x + Math.cos(a) * q, line[i][1] * h, z + Math.sin(a) * q]; }, out = (k: number, i: number): P3 => { const a = turn + (k / N) * tau, v = [0.05, 0.25, 0.42, 0.6, 1.2][i], m = 1 / Math.hypot(1, v); return [Math.cos(a) * m, v * m, Math.sin(a) * m]; };
  for (let k = 0; k < N; k++) for (let i = 0; i < 4; i++) { const u = DENSE[0] + 0.0587 * k, v = DENSE[1] + 0.057 * i; l.leaf([at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)], [out(k, i), out(k + 1, i), out(k + 1, i + 1), out(k, i + 1)], [u, v, u + 0.0587, v + 0.057], 0xdcebcf, i ? 1 : 0.5); }
}
/** A rose on a stem of its own, as high as a child. */
function standard(l: Pile, p: Pile, x: number, z: number, bloom: number) {
  p.foot = [x, z]; p.beam(0x5e4a34, [x, -0.1, z], [x, 1.15, z], 0.025, 0.02, 3); p.beam(0x3e5a38, [x + 0.07, -0.1, z], [x + 0.07, 1.35, z], 0.014, 0.014, 3); p.foot = null; bush(l, x, z, 0.46, 0.78, bloom, 1.02, 8);
}
/** One broad low planting around the long pool. It touches the stone, and bulges at the corners, where the cones grow out of it. */
function planting(l: Pile) {
  const { x, z } = POOL, a = POOL.w / 2 + 0.4, b = POOL.d / 2 + 0.4, corner: P2[] = [[a + 1.05, b - 1.35], ...Array.from({ length: 8 }, (_, i): P2 => { const t = (-38 + i * 23.7) * rad; return [a + 0.55 + Math.cos(t) * 1.3, b + 0.55 + Math.sin(t) * 1.3]; }), [a - 1.35, b + 1.05]], ring: P2[] = [];
  for (const [s, t] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) ring.push(...(s === t ? corner : [...corner].reverse()).map(([u, v]): P2 => [u * s, v * t]));
  const line = ring.flatMap(([u, v], i) => { const [c, d] = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(c - u, d - v) / 0.75); return Array.from({ length: n }, (_, j): P2 => [u + ((c - u) * j) / n, v + ((d - v) * j) / n]); }), n = line.length;
  l.foot = null; /** Across: from the stone over the top and down to the grass. */
  const bands = [[0, 0.3, 1], [0.4, 0.5, 1], [0.86, 0.46, 0.75], [1, -0.05, 0.12]], at = (i: number, k: number): P3 => { const [u, v] = line[i % n], c = Math.max(-a, Math.min(a, u)), d = Math.max(-b, Math.min(b, v)), [t, y] = bands[k], w = k && k < 3 ? 0.12 * (hash(i % n, k, 5) - 0.5) : 0; return [x + c + (u - c) * (t + w * 0.4), y + w, z + d + (v - d) * (t + w * 0.4)]; };
  const out = (i: number, k: number): P3 => { const [u, v] = line[i % n], c = u - Math.max(-a, Math.min(a, u)), d = v - Math.max(-b, Math.min(b, v)), m = Math.hypot(c, d) || 1, up = bands[k][2], s = Math.sqrt(1 - up * up); return [(c / m) * s, up, (d / m) * s]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const u = DENSE[0] + 0.117 * (i % 4), v = DENSE[1] + 0.07 * k; l.leaf([at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], [out(i, k), out(i + 1, k), out(i + 1, k + 1), out(i, k + 1)], [u, v, u + 0.117, v + 0.085], 0xd2e2c0, 1, k === 2 ? 0.5 : 1); }
  // Loose shoots break the outline.
  for (let i = 0; i < n; i++) { const [px, py, pz] = at(i, 1 + (i % 2)), t = tau * hash(i, 71), c = Math.cos(t), s = Math.sin(t), w = 0.26 + 0.14 * hash(i, 72), up: P3 = [c * 0.3, 0.95, s * 0.3]; l.leaf([[px - s * w - c * w, py - 0.03, pz + c * w - s * w], [px + s * w - c * w, py - 0.03, pz - c * w - s * w], [px + s * w + c * w, py + 0.13, pz - c * w + s * w], [px - s * w + c * w, py + 0.13, pz + c * w + s * w]], [up, up, up, up], TUFTS[i & 1], 0xd2e2c0); }
  for (const s of sides) for (const t of sides) cone(l, x + s * (a + 0.62), z + t * (b + 0.62), 0.74, 1.95);
  l.foot = null;
}

/** Five beds in a fan around the eastern end, between two round paths and the short ones that join them. */
const FAN = [[-90, -55], [-55, -18.5], [-18.5, 20], [20, 55], [55, 90]].map(([a, b]) => [[9.2, 0], [9.2, 0.33], [9.2, 0.67], [9.2, 1], [6, 1], [6, 0.5], [6, 0]].map(([r, t]): P2 => { const q = 0.85 / r / rad, k = (a + q + (b - a - 2 * q) * t) * rad; return [80.75 + Math.cos(k) * r, -69.65 + Math.sin(k) * r]; }));
/** The beds between the grass paths. */
const BEDS: P2[][] = [
  [[24.6, -73.4], [44.4, -73.4], [44.4, -66], [24.6, -66], [23.2, -68], [23.2, -71.6]], [[22.4, -78.9], [36.3, -78.9], [39.4, -77.1], [44.6, -77.5], [44.6, -76], [22.4, -76]], [[21.4, -63.6], [24.2, -63.4], [44.6, -63.3], [44.6, -62.3], [39.7, -62.3], [36.2, -59.8], [29.6, -59.4], [23.6, -60], [21, -61.4]],
  [[25.4, -56.7], [37.2, -57.4], [40.8, -60.1], [44.6, -60.1], [44.6, -55.6], [43.2, -50.6], [27.6, -50.6]], [[25.6, -88.8], [42.6, -88.6], [44.6, -86.7], [44.6, -80.8], [40.4, -79.8], [36.2, -81.8], [25.4, -81.8]],
  [[61.8, -73.2], [80.4, -73.2], [83.4, -72.4], [84.6, -69.6], [83.6, -66.8], [80.8, -66], [61.8, -66]], [[61.8, -86], [68.4, -88.6], [68.8, -88.6], [68.8, -75.8], [61.8, -75.8]], [[71, -88.8], [79.4, -89.8], [79.4, -75.8], [76.4, -75.8], [76.4, -80.2], [73.9, -80.2], [73.9, -75.8], [71, -75.8]],
  [[61.6, -63.4], [68.8, -63.4], [68.8, -50.4], [63, -50.4], [61.2, -54.4]], [[71, -63.4], [74.3, -63.4], [74.3, -59.5], [76.7, -59.5], [76.7, -63.4], [79.4, -63.4], [79.4, -53.4], [77, -50.4], [71, -50.4]],
  ...FAN,
  [[48.8, -37.8], [56.6, -37.8], [56.6, -12.2], [48.8, -12.2]], [[48.8, -8.6], [56.6, -8.6], [56.6, -3.4], [48.8, -3.4]],
  [[28.4, -47.4], [43.4, -47], [45.4, -42.4], [45.4, -12.2], [42.2, -12.2], [40.9, -30], [28.4, -38.4]], [[28.2, -35], [37.8, -28.6], [38.6, -22.6], [27.4, -22.8]], [[27.2, -19.4], [38.8, -19.2], [39.3, -12], [26.6, -12.4]], [[15.2, -33], [17.1, -33.8], [17.2, -18.6], [15.2, -18.6]], [[19.8, -34.6], [24.6, -36.8], [24.2, -19.2], [19.8, -19.2]],
  [[61.6, -41.4], [64, -46.2], [76.8, -46.2], [79.2, -42.8], [80.4, -35.4], [79.2, -30.8], [70.2, -37.4], [69.9, -41.4]], [[60.2, -31.4], [62, -31.2], [72.6, -20.9], [64.4, -14.4], [64.2, -12.2], [60.2, -12.2]], [[66.2, -31.6], [69, -34.4], [78.6, -27.2], [74.8, -22.8]], [[76.8, -20.6], [81.2, -25.2], [84.6, -22.6], [83.2, -14.6]],
];
const within = (r: P2[], x: number, z: number) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
const inner = (r: P2[], x: number, z: number, m: number) => within(r, x, z) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => within(r, x + a, z + b));
/** Seats: where, and the bearing they look to. */
const BENCHES: P3[] = [[47.7, -79.9, 180], [58.6, -79.9, 180], [44, -49, 90], [61.9, -50.1, 270], [80.2, -52.2, 300], [81.3, -44.9, 250], [48, 10, 0], [58, 10, 0], [22.6, -8.4, 60]];
const LAMPS: P2[] = [[59.6, -42], [45.7, -42], [45.7, -55.8], [59.6, -55.8], [11.2, -51.2], [11.2, -46.2], [80.3, -58], [46.6, -10], [59.2, -10]];
const PIERS: P2[] = [[10.2, -51.8], [10.2, -45.6], [10.2, -57.8], [10.2, -39.6]];

function roseGarden() {
  const l = new Pile(), p = new Pile(), e = new Pile(), lit = new Pile();
  for (const [n, bed] of BEDS.entries()) {
    e.sheet(0x1b140e, bed, 0.07, 7);
    const turn = bed.reduce((s, [a, b], i) => { const [c, d] = bed[(i + 1) % bed.length]; return s + a * d - b * c; }, 0) > 0 ? 1 : -1, set: P2[] = [];
    const plant = (x: number, z: number, gap: number, edge: boolean) => {
      if (!inner(bed, x, z, 0.36) || set.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < gap * gap)) return; const i = set.push([x, z]) + n * 90;
      // A few bushes of each kind stand together. The low ones are at the edge.
      const part = Math.floor(x / 5.2 + z / 11) * 7 + Math.floor(z / 4.6), low = 0.78 + 0.34 * hash(part, n, 2); bush(l, x, z, (edge ? 0.6 : 0.74) * (0.86 + 0.34 * hash(i, 3)), (edge ? 0.62 : 0.88) * low * (0.8 + 0.42 * hash(i, 4)), KINDS[Math.floor(hash(part, n) * KINDS.length)], 0.05, edge ? 5 : 6, edge ? 3 : 4);
    };
    // First along the edge, so that no corner stays bare, then the middle.
    bed.forEach(([a, b], i) => {
      const [c, d] = bed[(i + 1) % bed.length], long = Math.hypot(c - a, d - b), u = (c - a) / long, w = (d - b) / long, k = Math.ceil(long / 5);
      for (let j = 0; j < k; j++) { const s = (long * j) / k, t = (long * (j + 1)) / k; e.face(0x3d4a2a, [a + u * s, -0.12, b + w * s], [a + u * t, -0.12, b + w * t], [a + u * t, 0.07, b + w * t], [a + u * s, 0.07, b + w * s]); }
      for (let t = 0.6, j = 0; t < long - 0.3; t += 1.15 + 0.5 * hash(i, j, n), j++) { const m = 0.58 + 0.22 * hash(j, i, n); plant(a + u * t - w * m * turn, b + w * t + u * m * turn, 1.08, true); }
    });
    const xs = bed.map((q) => q[0]), zs = bed.map((q) => q[1]); let j = 0; for (let z = Math.min(...zs) + 0.7; z < Math.max(...zs); z += 1.3, j++) for (let x = Math.min(...xs) + 0.5 + (j % 2) * 0.76, i = 0; x < Math.max(...xs); x += 1.5, i++) for (const k of [1, 0.4, -0.7]) plant(x + (hash(i, j, n) - 0.5) * 0.7 * k, z + (hash(j, i, n) - 0.5) * 0.6 * k, 1.12, false);
  }
  for (const z of [-32, -25, -18]) for (const x of [50.2, 55.2]) standard(l, p, x, z, some([crimson, white, blush, yellow], x, z));
  for (const z of [-36.6, -28.5, -21.5, -13.4]) for (const x of [49.6, 55.8]) cone(l, x, z, 0.62, 1.7);
  l.foot = null;
  // The long pool in its low hedge, with lilies.
  const { x: px, z: pz, w, d } = POOL, high: P2 = [px, pz - 4]; e.foot = high;
  const ring = (g: number): P2[] => rect(w + g * 2, d + g * 2, px, pz), stone = 0xb3aea1;
  e.skirt(stone, ring(0.42), -0.8, ring(0.42), 0.3).skirt(0xc3beb1, ring(0.42), 0.3, ring(-0.02), 0.32).skirt(0x4f5a50, ring(-0.02), 0.32, ring(-0.02), -0.3);
  l.foot = high; for (let i = 0; i < 26; i++) { const c = i % 3, x = px + [-0.9, 1.1, 0.2][c] + (hash(i, 61) - 0.5) * 1.3, z = pz + [-3.4, 0.6, 3.9][c] + (hash(i, 62) - 0.5) * 1.9, r = 0.13 + 0.1 * hash(i, 63), t = tau * hash(i, 64); l.card([x - Math.cos(t) * r, 0.155 + 0.002 * i, z - Math.sin(t) * r], [Math.cos(t) * r * 2, 0, Math.sin(t) * r * 2], [-Math.sin(t) * r, 0, Math.cos(t) * r], [0, 1, 0], i % 6 ? [0.8, 0.55, 0.83, 0.58] : ROSES[2], i % 6 ? 0xd9f0b0 : i % 4 ? blush : white); }
  planting(l);
  // The round basin, flowers around it, and its jet.
  const [cx, cz] = ROUND; e.foot = ROUND; e.turned(stone, [[2.5, -0.8], [2.5, 0.44], [2.44, 0.48], [2.08, 0.48], [2.06, -0.2]], cx, cz, 28); e.turned(0x9c978a, [[0.42, -0.2], [0.34, 0.3], [0.2, 0.44], [0.2, 0.62], [0.77, 0.87], [0.8, 0.95], [0.1, 0.84]], cx, cz, 14); e.foot = null;
  e.sheet(0x1b140e, ngon(5.4, 20, 0, cx, cz), 0.07, 3.2);
  for (let i = 0; i < 44; i++) { const a = ((i + 0.3 * hash(i, 5)) / 44) * tau, r = (i % 2 ? 4.7 : 3.55) + 0.2 * hash(i, 6), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if ([[50.91, -51.81], [51.11, -45.17], [56.94, -51.61]].every(([u, v]) => Math.hypot(x - u, z - v) > 0.8)) bush(l, x, z, 0.46, (i % 2 ? 0.46 : 0.7) * (0.85 + 0.3 * hash(i, 8)), i % 2 ? [white, yellow][(i >> 2) % 2] : crimson, 0.04, 4); }
  l.foot = null;
  // The wall at the head of the garden. The figures on the real one are left out.
  e.foot = [52.4, -90.2]; e.at(52.4, -90.2, 180);
  e.box(0xb8b1a0, -3.7, 3.7, -0.8, 1.75, -0.2, 0.2).box(0xc6c0b0, -4.1, 4.1, 1.75, 1.95, -0.32, 0.32).box(0xa9a291, -4.0, 4.0, -0.8, 0.25, -0.34, 0.34);
  for (const s of sides) e.box(0xbdb6a5, s * 4.05 - 0.4, s * 4.05 + 0.4, -0.8, 2.1, -0.42, 0.42).box(0xc9c3b3, s * 4.05 - 0.5, s * 4.05 + 0.5, 2.1, 2.24, -0.52, 0.52);
  for (const x of [-2.4, 0, 2.4]) { e.box(0xc6c0b0, x - 1.05, x + 1.05, 0.45, 0.53, -0.26, -0.2).box(0xc6c0b0, x - 1.05, x + 1.05, 1.5, 1.58, -0.26, -0.2); for (const s of sides) e.box(0xc6c0b0, x + s * 1.01 - 0.04, x + s * 1.01 + 0.04, 0.53, 1.5, -0.26, -0.2); }
  e.at(); e.foot = null;
  // Stone piers and iron rails beside the western path.
  for (const [x, z] of PIERS) { e.foot = [x, z]; e.box(0x9a9384, x - 0.38, x + 0.38, -0.6, 1.75, z - 0.38, z + 0.38).box(0xb5afa0, x - 0.48, x + 0.48, 1.75, 1.9, z - 0.48, z + 0.48).skirt(0xb5afa0, rect(0.8, 0.8, x, z), 1.9, rect(0.1, 0.1, x, z), 2.15); }
  e.foot = null;
  for (const s of [-54.8, -42.6]) { for (const y of [0.25, 1.2]) p.beam(iron, [10.2, y, s - 2.6], [10.2, y, s + 2.6], 0.022); for (const z of row(27, 5)) p.beam(iron, [10.2, 0.05, s + z], [10.2, 1.36, s + z], 0.013, 0.013, 3); }
  gazebo(p, e, l, lit);
  for (const [x, z, look] of BENCHES) {
    p.foot = [x, z]; p.at(x, z, look, 0.06); for (const [y, v] of [[0.44, -0.2], [0.45, -0.05], [0.45, 0.1]]) p.box(0x6b4f35, -0.95, 0.95, y, y + 0.045, v - 0.065, v + 0.065, false); for (const [y, v] of [[0.6, 0.2], [0.75, 0.24], [0.9, 0.28]]) p.box(0x6b4f35, -0.95, 0.95, y, y + 0.11, v, v + 0.04, false);
    for (const s of [-0.75, 0.75]) p.beam(iron, [s, 0, -0.2], [s, 0.45, -0.16], 0.035).beam(iron, [s, 0, 0.26], [s, 1.02, 0.34], 0.035).beam(iron, [s, 0.42, -0.2], [s, 0.42, 0.24], 0.03);
  }
  p.at();
  for (const [x, z] of LAMPS) { p.foot = lit.foot = [x, z]; p.turned(iron, [[0.16, -0.2], [0.16, 0.1], [0.09, 0.32], [0.055, 0.5], [0.045, 2.9], [0.13, 3.05]], x, z, 6).turned(iron, [[0.24, 3.5], [0.16, 3.62], [0.03, 3.74], [0, 3.82]], x, z, 6); lit.turned(0xfff0d2, [[0.19, 3.5], [0.11, 3.05]], x, z, 6); }
  p.foot = lit.foot = null;
  // A plain board with the name.
  p.foot = [10.1, -42.6]; p.at(10.1, -42.6, 270); p.block(0xcfc6a8, 0, 0.44, 0, 2.7, 0.92, 0.05).block(0x2f4030, 0, 0.48, -0.02, 2.62, 0.84, 0.05); p.at(); p.foot = null;
  const green = new THREE.MeshStandardMaterial({ map: leafy(), alphaTest: 0.38, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75, envMapIntensity: 0.5 }), plants = new THREE.Mesh(l.geometry(), green); plants.castShadow = plants.receiveShadow = true;
  // As for all leaves of the game: no picture turns a dark side to you, what counts is where it is on the bush.
  // And a picture seen from its edge fades, or it would be a dark streak.
  green.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <alphatest_fragment>', 'if (vMapUv.x < .51 || vMapUv.y < .5 || vMapUv.y > .75) diffuseColor.a *= smoothstep(.1, .34, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))));\n#include <alphatest_fragment>'); }; green.customProgramCacheKey = () => 'roses';
  // Lamps under the jet.
  lit.foot = ROUND; for (let i = 0; i < 6; i++) lit.block(0xfff4dc, cx + Math.cos(i * 1.047) * 1.5, 0.14, cz + Math.sin(i * 1.047) * 1.5, 0.16, 0.05, 0.16);
  const foot: P2 = [10.1, -42.6], sign = names(lit, '#ffe6bd', [['WOODLAND PARK', '#efe6cc', 0.2, [10.04, 1.08, -42.6], 270, foot], ['ROSE GARDEN', '#efe6cc', 0.2, [10.04, 0.74, -42.6], 270, foot]]);
  return placed(GARDEN, 0, e.and(p).of('stone'), plants, sign, basins(), jet());
}
/** Eight white posts with lattice between them, a shingled hat, and roses that climb. */
function gazebo(p: Pile, e: Pile, l: Pile, lit: Pile) {
  const [x, z] = BOWER, post = 0xeeeade, R = 1.88, at = (k: number, r = R): P2 => [x + Math.cos((k + 0.5) * pi / 4) * r, z + Math.sin((k + 0.5) * pi / 4) * r], ring = (r: number) => ngon(r, 8, pi / 8, x, z);
  p.foot = e.foot = l.foot = lit.foot = BOWER; const slat = (a: P3, b: P3) => p.face(post, [a[0], a[1] - 0.026, a[2]], [b[0], b[1] - 0.026, b[2]], [b[0], b[1] + 0.026, b[2]], [a[0], a[1] + 0.026, a[2]]);
  // The ground slopes here: the floor lies above its highest side, with steps at both openings.
  for (const q of [p, e, l, lit]) q.at(0, 0, 0, 0.24);
  e.skirt(0xa7a294, ring(2.25), -1.2, ring(2.25), 0.16).sheet(0xb4afa2, ring(2.25), 0.16); for (const s of sides) for (const j of [1, 2]) e.block(0xa39e90, x + s * (2.06 + j * 0.16), -1.2, z, j * 0.32, 1.36 - j * 0.17, 1.5);
  for (let k = 0; k < 8; k++) {
    const [a, b] = at(k), [c, d] = at(k + 1), open = k === 3 || k === 7, mix = (t: number, y: number): P3 => [a + (c - a) * t, y, b + (d - b) * t];
    p.beam(post, [a, 0.1, b], [a, 2.5, b], 0.075); p.beam(post, mix(0, 2.42), mix(1, 2.42), 0.08).beam(post, mix(0, 2.08), mix(1, 2.08), 0.035);
    for (let i = 0; i < 6; i++) { slat(mix(i / 6, 2.1), mix((i + 1) / 6, 2.4)); slat(mix((i + 1) / 6, 2.1), mix(i / 6, 2.4)); }
    // Curved braces make an arch of every side.
    for (const [f, t] of [[0, 1], [1, -1]]) p.beam(post, mix(f, 1.6), mix(f + t * 0.1, 1.9), 0.028).beam(post, mix(f + t * 0.1, 1.9), mix(f + t * 0.32, 2.08), 0.028);
    if (open) continue;
    p.beam(post, mix(0, 0.95), mix(1, 0.95), 0.045).beam(post, mix(0, 0.3), mix(1, 0.3), 0.035); for (let i = 0; i < 5; i++) { slat(mix(i / 5, 0.32), mix((i + 1) / 5, 0.92)); slat(mix((i + 1) / 5, 0.32), mix(i / 5, 0.92)); }
  }
  const roof = 0x6f6a5e; p.skirt(post, ring(2.3), 2.42, ring(2.3), 2.56).skirt(0xd9d4c6, ring(2.28), 2.44, ring(1.7), 2.5);
  for (const [r0, y0, r1, y1, c] of [[2.36, 2.54, 1.62, 3.02, roof], [1.66, 3, 0.96, 3.48, 0x757063], [1, 3.46, 0.42, 3.9, roof]]) p.skirt(c, ring(r0), y0, ring(r1), y1);
  p.skirt(post, ring(0.36), 3.88, ring(0.36), 4.14).skirt(roof, ring(0.5), 4.12, ring(0.03), 4.5).beam(post, [x, 4.45, z], [x, 4.85, z], 0.03, 0.01);
  // The climbers wind around four posts, with leaves on every side of them, and end below the rim.
  for (const [i, k] of [0, 2, 4, 6].entries()) for (let j = 0; j < 14; j++) {
    const [a, b] = at(k), t = (k + 0.5) * pi / 4 + j * 2.2, c = Math.cos(t), s = Math.sin(t), y = 0.06 + j * 0.135, w = 0.3 - 0.009 * j, q = 0.1 + 0.05 * hash(i, j), n: P3 = [c * 0.86, 0.5, s * 0.86], p4: P3[] = [[a + c * q + s * w, y, b + s * q - c * w], [a + c * q - s * w, y, b + s * q + c * w], [a + c * (q + 0.05) - s * w * 0.8, y + 0.52, b + s * (q + 0.05) + c * w * 0.8], [a + c * (q + 0.05) + s * w * 0.8, y + 0.52, b + s * (q + 0.05) - c * w * 0.8]];
    l.leaf(p4, [n, n, n, n], j % 2 ? SHOOT : swap(SHOOT), 0xdbe8cc, 0.8); if (j < 1) continue;
    const e_ = (hash(i, j) - 0.5) * 0.2, X = a + c * (q + 0.07) - s * e_, Z = b + s * (q + 0.07) + c * e_, v = y + 0.14, o = 0.12; l.leaf([[X + s * o, v, Z - c * o], [X - s * o, v, Z + c * o], [X - s * o - c * 0.04, v + 0.23, Z + c * o - s * 0.04], [X + s * o - c * 0.04, v + 0.23, Z - c * o - s * 0.04]], [n, n, n, n], ROSES[(i + j) & 7], i % 2 ? blush : crimson, 0.8, 1.1);
  }
  for (let k = 0; k < 24; k++) { const f = k / 3, i = Math.floor(f), [a, b] = at(i, 2.2), [c, d] = at(i + 1, 2.2), t = f - i; lit.block(0xfff0cf, a + (c - a) * t, 2.33, b + (d - b) * t, 0.05, 0.07, 0.05); }
  p.foot = e.foot = l.foot = lit.foot = null; for (const q of [p, e, l, lit]) q.at();
}
/** The water of both pools, as calm as it gets. */
function basins() {
  const w = new Pile(), { x, z } = POOL; w.foot = [x, z - 4]; w.sheet(0x3a4a42, rect(POOL.w, POOL.d, x, z), 0.15); w.foot = ROUND; w.sheet(0x3a4a42, ngon(2.08, 28, 0, ...ROUND), 0.2);
  const g = w.geometry(), n = g.attributes.position.count, tint = new THREE.BufferAttribute(new Float32Array(n * 4), 4); for (let i = 0; i < n; i++) { tint.setXYZW(i, 0.2, 0.27, 0.23, 0.2); g.attributes.normal.setXYZ(i, 0, 1, 0); }
  g.setAttribute('tint', tint); g.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(n * 2).fill(99), 2)); if (g.attributes.position.count) { const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); if (b.clone().sub(a).cross(c.clone().sub(a)).y < 0) { p.setXYZ(i + 1, c.x, c.y, c.z); p.setXYZ(i + 2, b.x, b.y, b.z); } } }
  // The same program as in the lock at Ballard, which also draws where there is no haze.
  const m = waterMaterial(), compile = m.onBeforeCompile; m.customProgramCacheKey = () => 'lock water';
  m.onBeforeCompile = (s, r) => { compile.call(m, s, r); s.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + s.fragmentShader; };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}
function jet() {
  const j = new Pile(), [x, z] = ROUND; j.foot = ROUND;
  j.beam(0xffffff, [x, 0.9, z], [x, 2.5, z], 0.05, 0.025, 5);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * tau, r = i % 2 ? 0.95 : 0.6, top = i % 2 ? 2.35 : 2.6, on = (t: number): P3 => [x + Math.cos(a) * r * t, 0.95 + 4 * (top - 0.95) * (t * 0.62) * (1.32 - t), z + Math.sin(a) * r * t]; for (let k = 2; k < 8; k++) j.beam(0xffffff, on(k / 6), on((k + 1) / 6), 0.016 + 0.004 * k, 0.02 + 0.004 * k, 3); }
  const o = new THREE.Mesh(j.geometry(), new THREE.MeshStandardMaterial({ color: 0xf4f8fa, transparent: true, opacity: 0.42, roughness: 0.3, depthWrite: false, emissive: 0xffe2b8, emissiveIntensity: 0 })); o.name = 'jet'; return o;
}
/** Everything stands on the land below its own foot. probes: spots that tell whether the land has changed. wet: where the map has cut out its own water, so there the land beside it counts. */
const settle = (middle: P2, probes: P2[], wet: number[][] = []): Landmark['fit'] => (o, land) => {
  const read = (x: number, z: number) => (land(o.position.x + x - middle[0], o.position.z + z - middle[1]) ?? o.position.y) - o.position.y;
  const ground = (x: number, z: number) => { const w = wet.find(([a, b, c, d]) => x > a && x < b && z > c && z < d); if (!w) return read(x, z); const l = read(w[0], z); return l + ((read(w[1], z) - l) * (x - w[0])) / (w[1] - w[0]); };
  const now = probes.map(([x, z]) => ground(x, z).toFixed(2)).join(); if (o.userData.now === now) return; o.userData.now = now;
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, feet = g?.userData.feet as number[] | undefined; if (!g || !feet) return;
    const p = g.attributes.position, y0 = (g.userData.y ??= Float32Array.from({ length: p.count }, (_, i) => p.getY(i))) as Float32Array; let ax = NaN, az = NaN, y = 0;
    for (let i = 0; i < p.count; i++) { const x = feet[i * 2], z = feet[i * 2 + 1]; if (x !== ax || z !== az) { ax = x; az = z; y = ground(x, z); } p.setY(i, y0[i] + y); }
    p.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  });
};

// ---- The west gate ----

const WEST: P2 = [-214, -411], cedar = [0x74402a, 0x844a2f, 0x693624, 0x8f5636, 0x5a2d1c], old = [0x3a251c, 0x402920, 0x342019, 0x462d22, 0x2d1b15], aged = [0x251812, 0x291b15, 0x21150f, 0x2d1d16, 0x1c110d], X0 = -251.3, X1 = -209.4, FRONT = -408.1, BACK = -399.2;
/** Boards of cedar, one above the other, on a wall that faces a bearing: w wide, its middle at x, z. */
function boards(p: Pile, x: number, z: number, look: number, w: number, y0: number, y1: number, gap = 0, seed = 0, kind = old, step = 0.17) {
  const n = Math.round((y1 - y0) / step), h = (y1 - y0) / n; p.at(x, z, look);
  for (let i = 0; i < n; i++) { const c = kind[Math.floor(hash(i, seed, 77) * 5)], a = y0 + i * h + gap / 2, b = a + h - Math.max(gap, 0.014); if (gap) p.box(c, -w / 2, w / 2, a, b, -0.02, 0.02); else p.face(c, [-w / 2, a, -0.03], [-w / 2, b, -0.045], [w / 2, b, -0.045], [w / 2, a, -0.03]).face(0x2a1710, [-w / 2, b, -0.045], [-w / 2, b + 0.014, -0.03], [w / 2, b + 0.014, -0.03], [w / 2, b, -0.045]); }
  p.at();
}
/** The shop on the other side of the gate, which closes the square in the north. */
const STORE: P2[] = [[-212.8, -435.8], [-182.8, -435.7], [-182.8, -427], [-184.9, -427], [-185, -422.6], [-208.4, -422.7], [-208.4, -427.5], [-212.8, -427.5]];
function westGate() {
  const wood = new Pile(), p = new Pile(), glass = new Pile(), lit = new Pile(), all = [wood, p, glass, lit], soffit = 3.35, top = 3.92, mid = -211.6, pale = 0xa3a198;
  /** Houses stand level. Whatever stands by itself goes with the ground below it. */
  const stand = (at: P2 | null) => { for (const q of all) q.foot = at; }; stand(WEST);
  /** A base of concrete in front of a wall, as high above the ground there as it is seen from the square. */
  const base = (x0: number, x1: number, z0: number, z1: number, high: number, foot: P2) => { p.foot = foot; p.box(pale, x0, x1, -1.4, high - 0.03, z0, z1).box(0xb0aea5, x0 - 0.01, x1 + 0.01, high - 0.03, high, z0 - 0.01, z1 + 0.01); p.foot = WEST; };
  // The ticket hall: a long low house under a flat roof that reaches out over the queue. Parts: from, to, how far it steps back, and of what.
  const parts: [number, number, number, 'wood' | 'window' | 'tickets' | 'doors'][] = [[X0, -240, 0, 'wood'], [-240, -231, 2.3, 'tickets'], [-231, -228, 0, 'window'], [-228, -219, 0, 'wood'], [-219, -210, 0, 'doors'], [-210, X1, 0, 'wood']];
  for (const [a, b, back, what] of parts) {
    const z = FRONT + back, w = b - a, x = (a + b) / 2;
    if (what === 'wood') { boards(wood, x, z, 0, w, a < -240 ? -0.52 : 0, soffit, 0, a); if (w > 1) base(a, b, z - 0.1, z + 0.2, 0.5, [x, z - 1]); continue; }
    if (back) for (const [e, s] of [[a, 90], [b, 270]]) { boards(wood, e, z - back / 2, s, back, -0.52, soffit, 0, e); wood.block(old[4], e + (s === 90 ? -0.04 : 0.04), -0.7, FRONT, 0.16, soffit + 0.7, 0.12); base(e - 0.09, e + 0.09, FRONT, z, 0.5, [e, z - 1]); }
    p.box(0x31353b, a, b, soffit - 0.12, soffit, z - 0.08, z + 0.1); const n = what === 'tickets' ? 6 : what === 'doors' ? 6 : 2, sill = what === 'doors' ? -0.12 : what === 'tickets' ? 0.62 : 0.42;
    if (what !== 'doors') { base(a, b, z - 0.06, z + 0.2, 0.42, [x, z - 1]); if (back) boards(wood, x, z, 0, w, -0.4, sill, 0, a + 3); }
    glass.at(x, z, 0).face(0x46585e, [-w / 2, sill, 0.02], [-w / 2, soffit, 0.02], [w / 2, soffit, 0.02], [w / 2, sill, 0.02]).at();
    for (let i = 0; i <= n; i++) p.block(0x1d2024, a + (w * i) / n, sill, z, 0.08, soffit - sill, 0.12); p.block(0x1d2024, x, sill - 0.02, z, w, 0.07, 0.14); p.block(0x1d2024, x, 2.42, z, w, 0.09, 0.12);
    if (what === 'tickets') { p.block(0x55595c, x, sill, z - 0.2, w, 0.05, 0.45); for (let i = 0; i < n; i++) { const u = a + (w * (i + 0.5)) / n; p.block(0x15181b, u, 2.52, z - 0.05, 1.3, 0.62, 0.06); lit.block(0x9ff08a, u, 2.72, z - 0.09, 0.95, 0.16, 0.02); } }
    if (what === 'doors') for (const i of [2, 3]) for (const s of [0.12, 0.88]) p.beam(0xb9bdbd, [a + (w * (i + s)) / n, 0.95, z - 0.09], [a + (w * (i + s)) / n, 1.35, z - 0.09], 0.02);
  }
  // Paving below the roof, where the map had the old house.
  stand(null); p.sheet(0x9a978d, [[-240, FRONT + 0.1], [-231, FRONT + 0.1], [-231, FRONT + 2.3], [-240, FRONT + 2.3]], 0.03, 3); stand(WEST);
  // The other three walls, and glass around the corner by the gate. Posts close the corners.
  boards(wood, X0, (FRONT + BACK) / 2, 270, BACK - FRONT, -0.52, soffit, 0, 3); base(X0 - 0.1, X0 + 0.2, FRONT - 0.1, BACK, 0.5, [-245.6, FRONT - 1]); boards(wood, (X0 + X1) / 2, BACK, 180, X1 - X0, -1, soffit, 0, 4, old, 0.34);
  boards(wood, X1, -402.1, 90, 5.8, -0.4, soffit, 0, 5); base(X1 - 0.2, X1 + 0.1, -405, BACK, 0.4, [X1 + 1, -402]); glass.face(0x46585e, [X1, -0.3, FRONT], [X1, soffit, FRONT], [X1, soffit, -405], [X1, -0.3, -405]); for (const z of [FRONT, -406.5, -405]) p.block(0x1d2024, X1, -0.4, z, 0.12, soffit + 0.4, 0.09);
  for (const [x, z] of [[X0, FRONT], [X0, BACK], [X1, BACK]]) wood.block(old[4], x, -1.4, z, 0.13, soffit + 1.4, 0.13);
  /** One long steel rim, the same around the house, across the gate and around the shop. */
  const rim = (x0: number, x1: number, z0: number, z1: number) => p.box(steel, x0, x1, soffit + 0.02, top, z0, z1).box(0x323a49, x0 - 0.05, x1 + 0.05, top - 0.06, top, z0 - 0.05, z1 + 0.05).box(0x323a49, x0 - 0.05, x1 + 0.05, soffit + 0.02, soffit + 0.08, z0 - 0.05, z1 + 0.05).box(0x77796f, x0 + 0.12, x1 - 0.12, top, top + 0.03, z0 + 0.12, z1 - 0.12);
  rim(X0 - 1.6, X1 + 1.5, FRONT - 3, BACK + 0.9); p.face(0xd2ccbd, [X0 - 1.5, soffit, FRONT - 2.9], [X1 + 1.4, soffit, FRONT - 2.9], [X1 + 1.4, soffit, FRONT + 2.3], [X0 - 1.5, soffit, FRONT + 2.3]);
  p.box(steel, mid - 0.95, mid + 0.95, soffit + 0.02, top, -427.1, FRONT - 3).box(0x323a49, mid - 1, mid + 1, top - 0.06, top, -427.1, FRONT - 3.05).box(0x323a49, mid - 1, mid + 1, soffit + 0.02, soffit + 0.08, -427.1, FRONT - 3.05);
  for (const x of [X0 + 0.4, -240, -235.5, -231, -219, X1]) p.block(0x171a1e, x, -1.9, FRONT - 2.4, 0.16, soffit + 1.9, 0.16);
  for (const x of row(10, 38)) lit.block(0xfff3da, (X0 + X1) / 2 + x, soffit - 0.03, FRONT - 1.3, 2, 0.03, 0.12);
  for (let x = X0 - 1; x < X1 + 1.4; x += 1.4) lit.block(0xffe9bd, x, soffit - 0.14, FRONT - 2.85, 0.07, 0.11, 0.07); for (let z = -426; z < -411; z += 1.4) lit.block(0xffe9bd, mid - 0.85, soffit - 0.14, z, 0.07, 0.11, 0.07);
  for (const x of [-241, -248.6, -227.7]) p.beam(0x1b2130, [x, -1, FRONT - 0.13], [x, soffit, FRONT - 0.13], 0.05, 0.05, 6);
  // Slanted skylights for the hall below.
  for (const x of [-246, -236.4, -223, -213.6]) { const a = -407, b = -401.6; p.face(steel, [x - 2, top, a], [x - 2, top + 0.25, a], [x - 2, top + 1.5, b], [x - 2, top, b]).face(steel, [x + 2, top, a], [x + 2, top + 0.25, a], [x + 2, top + 1.5, b], [x + 2, top, b]).face(steel, [x - 2, top, b], [x + 2, top, b], [x + 2, top + 1.5, b], [x - 2, top + 1.5, b]).face(steel, [x - 2, top, a], [x + 2, top, a], [x + 2, top + 0.25, a], [x - 2, top + 0.25, a]); glass.face(0xa9bcc4, [x - 1.9, top + 0.28, a], [x + 1.9, top + 0.28, a], [x + 1.9, top + 1.53, b], [x - 1.9, top + 1.53, b]); for (const u of row(5, 4)) p.beam(0x3a4250, [x + u, top + 0.3, a], [x + u, top + 1.55, b], 0.04); }
  // A fountain to drink from, by the corner of the hall.
  stand([-242.4, -409.1]); for (const [i, [x, y]] of ([[-242.75, -0.1], [-242.75, 0.42], [-242.66, 0.64], [-242.48, 0.8], [-242.22, 0.87], [-241.85, 0.88]] as P2[]).entries()) { const next = ([[-242.75, 0.42], [-242.66, 0.64], [-242.48, 0.8], [-242.22, 0.87], [-241.85, 0.88]] as P2[])[i]; if (next) p.beam(0x5f6868, [x, y, -409.1], [next[0], next[1], -409.1], 0.075, 0.075, 8); }
  p.turned(0x737c7c, [[0.06, 0.84], [0.1, 0.9], [0.21, 0.97], [0.21, 1], [0.17, 1], [0, 0.95]], -241.8, -409.1, 12);
  // The gate: a way in, the board with the name, a turning gate for the way out, and a fence of cedar to the shop.
  stand(WEST); for (const z of [-414, -418.2, -421.2, -424.3]) for (const x of [mid - 0.7, mid + 0.7]) p.block(0x171a1e, x, -1.9, z, 0.15, soffit + 1.9, 0.15);
  const board: P2 = [mid, -416.1], turning: P2 = [mid, -419.7]; stand(board);
  boards(wood, mid - 0.68, -416.1, 270, 3.9, 0.42, 2.85, 0, 9, cedar); boards(wood, mid + 0.68, -416.1, 90, 3.9, 0.42, 2.85, 0, 10, cedar); p.box(0x22262b, mid - 0.66, mid + 0.66, -1.4, 0.42, -418.05, -414.15).box(0x22262b, mid - 0.7, mid + 0.7, 2.85, 2.93, -418.05, -414.15); wood.box(cedar[2], mid - 0.66, mid + 0.66, 0.42, 2.85, -418.04, -417.98).box(cedar[2], mid - 0.66, mid + 0.66, 0.42, 2.85, -414.2, -414.14);
  for (const [z, w, s] of [[-422.75, 2.9, 1], [-425.95, 3.1, 2]]) { stand([mid, z]); boards(wood, mid - 0.68, z, 270, w, 0.1, 2.62, 0.045, 20 + s, cedar); for (const y of [-0.05, 2.64]) p.block(0x22262b, mid - 0.68, y, z, 0.08, 0.08, w + 0.1); }
  stand(turning); p.block(0x171a1e, mid - 0.2, 2.5, -419.7, 1.5, 0.12, 2.8); for (const a of [0.4, 0.4 + pi / 2]) { const c = Math.cos(a) * 1.15, s = Math.sin(a) * 1.15; for (let y = 0.2; y < 2.45; y += 0.2) p.beam(0x15181b, [mid - 0.1 - c, y, -419.7 - s], [mid - 0.1 + c, y, -419.7 + s], 0.02, 0.02, 4); }
  p.block(0x15181b, mid - 0.1, -0.2, -419.7, 0.1, 2.7, 0.1); for (const e of sides) for (let y = 0.2; y < 2.45; y += 0.2) p.beam(0x15181b, [mid - 0.85, y, -419.7 + e * 1.35], [mid + 0.7, y, -419.7 + e * 1.35], 0.018, 0.018, 4);
  // A few penguins of my own walk along the beam.
  stand(WEST); for (const [i, [z, look, k]] of ([[-425.2, 262, 1.25], [-420.3, 278, 1.1], [-415.9, 250, 1.3], [-415.1, 292, 0.95], [-412.4, 268, 1.2]] as P3[]).entries()) penguin(p, mid - 0.62, top, z, look, k, i % 3);
  // The queue between its belts. Every post stands on its own spot of ground.
  for (const [i, z] of [-412.9, -414.3, -415.7].entries()) { const xs = row(6, 9.4).map((x) => x - 229 + (i === 1 ? 0.9 : 0)); xs.forEach((x, j) => {
    p.foot = [x, z]; p.turned(0x8f9494, [[0.16, -0.02], [0.16, 0.025], [0.028, 0.045], [0.026, 0.99]], x, z, 7).block(0x2d3b5c, x, 0.87, z, 0.075, 0.09, 0.075); p.foot = null;
    if (j) { const w = xs[j - 1]; for (const [a, b, c, d] of [[w, 0.92, (w * 2 + x) / 3, 0.86], [(w * 2 + x) / 3, 0.86, (w + x * 2) / 3, 0.86], [(w + x * 2) / 3, 0.86, x, 0.92]]) p.face(0x2d3b5c, [a, b - 0.028, z], [c, d - 0.028, z], [c, d + 0.028, z], [a, b + 0.028, z]); }
  }); }
  // The shop: the same cedar, glass and steel. Its doors are towards the square, its long window towards the zoo.
  stand(WEST); for (const [i, [x, z]] of STORE.entries()) {
    const [u, v] = STORE[(i + 1) % STORE.length], long = Math.hypot(u - x, v - z), look = Math.round(Math.atan2(v - z, u - x) / rad + 360) % 360, mx = (x + u) / 2, mz = (z + v) / 2; boards(wood, mx, mz, look, long, -2.6, soffit, 0, 60 + i, aged, i > 4 ? 0.17 : 0.34); wood.block(old[4], x, -2.6, z, 0.13, soffit + 2.6, 0.13);
    p.foot = null; p.at(mx, mz, look).box(pale, -long / 2 - 0.08, long / 2 + 0.08, -1, 0.42, -0.1, 0.1).at(); p.foot = WEST;
    const n = i === 7 ? 4 : i === 4 ? 14 : 0, w = i === 7 ? 6 : 19.6; if (!n) continue; const low = i === 7 ? -1.5 : -2;
    glass.at(mx, mz, look).face(0x46585e, [-w / 2, low, -0.14], [-w / 2, 2.7, -0.14], [w / 2, 2.7, -0.14], [w / 2, low, -0.14]).at(); p.at(mx, mz, look); for (let k = 0; k <= n; k++) p.block(0x1d2024, -w / 2 + (w * k) / n, low, -0.15, 0.09, 2.75 - low, 0.12); p.block(0x1d2024, 0, 2.7, -0.15, w, 0.12, 0.14).block(0x1d2024, 0, 1.3, -0.15, w, 0.07, 0.1); p.at();
    for (const e of row(i === 7 ? 3 : 7, w - 1.6)) lit.at(mx, mz, look).block(0xfff3da, e, soffit - 0.12, -0.3, 0.9, 0.05, 0.1).at();
  }
  rim(-213.4, -208, -436.4, -427); rim(-208.9, -182.2, -436.4, -422);
  const lime = '#9ad84e', leaf = '#cfe6b4', amber = '#f0a83c';
  const words = names(lit, '#ffe6bd', [['WOODLAND', lime, 0.42, [mid - 0.75, 2.05, -416.1], 270, board], ['PARK ZOO', lime, 0.42, [mid - 0.75, 1.42, -416.1], 270, board], ['WEST ENTRANCE', leaf, 0.24, [mid - 1.02, 3.64, -416.4], 270, WEST], ['TICKETS', amber, 0.25, [-229.4, 3.64, FRONT - 3.07], 0, WEST], ['MEMBERSHIP', amber, 0.22, [-214.2, 3.64, FRONT - 3.07], 0, WEST], ['ZOO STORE', lime, 0.3, [-196.7, 3.64, -421.93], 180, WEST]]);
  return placed(WEST, 0, wood.of('wood'), p.of('paint'), glass.of('glass'), words);
}
/** A plain penguin, some 60 cm high, with its white front towards you. way: it stands, leans forward, or spreads its flippers. */
function penguin(p: Pile, x: number, y: number, z: number, look: number, k: number, way: number) {
  p.at(x, z, look, y); const N = 8, tip = way === 1 ? 0.3 : 0.05, line: P2[] = [[0.1, 0.03], [0.15, 0.16], [0.135, 0.34], [0.075, 0.45], [0.085, 0.52], [0.03, 0.6]];
  const on = (i: number, j: number): P3 => { const a = ((j - 0.5) / N) * tau - pi / 2, [r, h] = line[i]; return [Math.cos(a) * r * k, h * k, (Math.sin(a) * r - h * tip) * k]; };
  for (let i = 1; i < line.length; i++) for (let j = 0; j < N; j++) p.face((j < 2 || j === 7) && i !== 4 && i < 5 ? 0xf6f4ec : 0x17191d, on(i - 1, j), on(i - 1, j + 1), on(i, j + 1), on(i, j));
  p.beam(0x3a3128, [0, 0.52 * k, (-0.07 - 0.5 * tip) * k], [0, 0.5 * k, (-0.18 - 0.5 * tip) * k], 0.024 * k, 0.005, 4); for (const e of sides) { const out = way === 2 ? 0.3 : 0.19; p.beam(0x17191d, [e * 0.12 * k, 0.37 * k, -0.37 * tip * k], [e * out * k, (way === 2 ? 0.24 : 0.12) * k, (0.03 - 0.2 * tip) * k], 0.04 * k, 0.014, 4).block(0x2a2622, e * 0.06 * k, 0, -0.03 * k, 0.07 * k, 0.03 * k, 0.13 * k); } p.at();
}

// ---- The south gate ----

const SOUTHERN: P2 = [-71, -88.7], brick = 0x3a241e, moss = 0x2a2818, timber = 0x47423c, batten = 0x2b2825, SHINGLES = [0x2e251f, 0x342a23, 0x29211b, 0x312721];
/** A spot of the slanting gate on the map. */
const askew = (x: number, z: number): P2 => { const c = Math.cos(228 * rad), s = Math.sin(228 * rad); return [SOUTHERN[0] + x * c - z * s, SOUTHERN[1] + x * s + z * c]; };
/** A hipped roof over an outline, up to another outline: course upon course of flat brown shingles, with moss above the rim. */
function roof(r: Pile, p: Pile, ring: P2[], y0: number, inside: P2[], y1: number) {
  const low = y0 + 0.16, n = Math.max(3, Math.round(Math.hypot(ring[0][0] - inside[0][0], ring[0][1] - inside[0][1]) / 0.55)), at = (t: number) => ring.map(([x, z], i): P2 => [x + (inside[i][0] - x) * t, z + (inside[i][1] - z) * t]);
  for (let k = 0; k < n; k++) { const a = at(k / n), b = at((k + 1) / n), ya = low + ((y1 - low) * k) / n, yb = low + ((y1 - low) * (k + 1)) / n; a.forEach(([x, z], i) => { const j = (i + 1) % a.length; r.face(k < n * 0.3 && hash(i, k, 3) < 0.6 - k / n ? moss : SHINGLES[Math.floor(hash(i, k) * 4)], [x, ya, z], [a[j][0], ya, a[j][1]], [b[j][0], yb, b[j][1]], [b[i][0], yb, b[i][1]]); }); }
  p.skirt(0x3a3029, ring, y0, ring, y0 + 0.17).sheet(0x5a4a3a, ring, y0);
}
const wall = (b: Pile, ring: P2[], y1: number, c = brick) => b.skirt(c, ring, -1.4, ring, y1);
/** A flat upright batten on a wall of boards. */
const strip = (p: Pile, c: number, x: number, y0: number, y1: number, z: number) => p.face(c, [x - 0.03, y0, z], [x - 0.03, y1, z], [x + 0.03, y1, z], [x + 0.03, y0, z]);
/** The raised middle of a roof: dark boards with a band of windows, and a roof of its own. */
function lantern(r: Pile, p: Pile, glass: Pile, x: number, z: number, w: number, d: number, y: number, h: number, over = 0.9) {
  const box = rect(w, d, x, z); p.skirt(batten, box, y, box, y + h); const long = w > d, e = Math.max(w, d) - Math.min(w, d), top = long ? rect(e, 0.02, x, z) : rect(0.02, e, x, z); roof(r, p, rect(w + over * 2, d + over * 2, x, z), y + h, top, y + h + (Math.min(w, d) / 2 + over) * 0.42);
  for (const [u, v, l, look] of [[x, z - d / 2, w, 0], [x + w / 2, z, d, 90], [x, z + d / 2, w, 180], [x - w / 2, z, d, 270]]) { glass.at(u, v, look).face(0x3d4c52, [-l / 2 + 0.3, y + h * 0.42, -0.03], [-l / 2 + 0.3, y + h * 0.9, -0.03], [l / 2 - 0.3, y + h * 0.9, -0.03], [l / 2 - 0.3, y + h * 0.42, -0.03]).at(); p.at(u, v, look); const n = Math.round(l / 0.6); for (let i = 0; i <= n; i++) strip(p, 0x4b443d, -l / 2 + (l * i) / n, y, y + h, -0.06); p.at(); }
}
function southGate() {
  const b = new Pile(), r = new Pile(), p = new Pile(), glass = new Pile(), lit = new Pile(), eave = 3.15, all = [b, r, p, glass, lit];
  for (const q of all) q.foot = SOUTHERN;
  /** A round post up to a beam, on a stone that sits on the ground. */
  const post = (x: number, z: number, h: number) => { p.beam(timber, [x, -1.2, z], [x, h, z], 0.17, 0.14, 8); p.foot = [x, z]; p.block(0x8c8778, x, -0.7, z, 0.5, 0.95, 0.5); p.foot = SOUTHERN; };
  // The covered gate, askew between the trees. The way through is beside the shop, as on the map: a small room on that side, a large one on the other.
  const G = (q: Pile) => q.at(SOUTHERN[0], SOUTHERN[1], 228), [x0, x1] = OPEN;
  for (const q of all) G(q);
  for (const [a, c, windows] of [[-6.7, x0, 1], [x1, 6.7, 2]]) {
    const x = (a + c) / 2, w = c - a; wall(b, rect(w, 4.4, x, 0), eave); p.box(0x9a9588, a - 0.05, c + 0.05, -1.2, 0.35, -2.27, 2.27);
    // Windows with a counter, and a lamp over each half.
    for (let k = 0; k < windows; k++) {
      const u = windows > 1 ? x - 1.45 + k * 2.9 : x, h = windows > 1 ? 1.15 : 0.62; p.box(batten, u - h, u + h, 0.95, 2.5, -2.28, -2.2).box(timber, u - h - 0.1, u + h + 0.1, 0.88, 0.96, -2.6, -2.2).box(timber, u - h - 0.1, u + h + 0.1, 2.5, 2.66, -2.33, -2.2);
      for (const e of windows > 1 ? sides : [0]) { const m = u + e * 0.56; glass.face(0x4a5c62, [m - 0.49, 1.05, -2.3], [m - 0.49, 2.42, -2.3], [m + 0.49, 2.42, -2.3], [m + 0.49, 1.05, -2.3]); lit.block(0xffe7bd, m, 2.7, -2.35, 0.5, 0.07, 0.1); }
    }
  }
  for (const z of [-3, 3]) for (const [u, e] of [[-6.9, 1], [x0 + 0.02, 0], [x1 - 0.02, 0], [3.75, 0], [6.9, -1]]) { p.beam(timber, [u, -1.2, z], [u, eave, z], 0.15, 0.13, 8); p.foot = askew(u, z); p.block(0x8c8778, u, -0.8, z, 0.46, 1, 0.46); p.foot = SOUTHERN; for (const s of sides) if (e !== -s) p.beam(timber, [u, 2.45, z], [u + s * 0.7, 3.05, z], 0.06); }
  // The leaves of the gate stand open.
  for (const [u, s] of [[x0 + 0.05, 1], [x1 - 0.05, -1]]) { for (const y of [0.25, 1.15, 2.1]) p.beam(iron, [u, y, 0.2], [u + s * 0.3, y, 2.7], 0.03); for (let i = 0; i <= 12; i++) p.beam(iron, [u + s * 0.025 * i, 0.1, 0.2 + i * 0.208], [u + s * 0.025 * i, 2.25, 0.2 + i * 0.208], 0.016, 0.016, 3); }
  for (const z of [-3, 3]) p.box(0x4b443c, -7.2, 7.2, eave - 0.24, eave + 0.06, z - 0.1, z + 0.1); for (const x of row(11, 13.6)) p.box(0x4b443c, x - 0.06, x + 0.06, eave - 0.04, eave + 0.14, -3.85, 3.85);
  roof(r, p, rect(15.4, 7.6), eave + 0.12, rect(7, 1.9), eave + 1.45); lantern228(r, p, glass, eave + 1.4);
  const way = (x0 + x1) / 2; p.box(0x26211d, x0 - 0.05, x1 + 0.05, 2.28, 2.86, -3.2, -3.1);
  for (const x of [-1.6, 0, 1.6]) lit.block(0xffe7bd, way + x, 2.72, 0, 0.3, 0.12, 0.3); for (const q of all) q.at();
  // The zoo's shop: brick piers, a hipped roof and a little lantern on top.
  const shop: P2[] = [[-68.4, -82.1], [-68.5, -67.4], [-50.2, -67.4], [-50.2, -85.6], [-64.5, -85.6]]; wall(b, shop, eave); roof(r, p, [[-69.6, -83], [-69.7, -66.2], [-49, -66.2], [-49, -86.8], [-65.6, -86.8]], eave, [[-62.3, -79.4], [-62.3, -73.6], [-56.5, -73.6], [-56.5, -79.4], [-62.2, -79.5]], eave + 2.3); lantern(r, p, glass, -59.4, -76.5, 5, 5, eave + 2.15, 1.25);
  for (const x of [-64.5, -58.5, -52.5]) { p.at(x, -67.4, 180).box(batten, -1.5, 1.5, 0.9, 2.6, -0.06, 0).box(0x9a9588, -1.6, 1.6, 0.78, 0.9, -0.14, 0).at(); glass.at(x, -67.4, 180); for (const u of [-0.75, 0.75]) glass.face(0x4a5c62, [u - 0.68, 0.98, -0.08], [u - 0.68, 2.52, -0.08], [u + 0.68, 2.52, -0.08], [u + 0.68, 0.98, -0.08]); glass.at(); }
  for (const z of [-79.5, -76.5, -73.5, -70.5]) { p.at(-68.5, z, 270).box(batten, -0.9, 0.9, 0.9, 2.6, -0.06, 0).at(); glass.at(-68.5, z, 270).face(0x4a5c62, [-0.8, 1, -0.08], [-0.8, 2.5, -0.08], [0.8, 2.5, -0.08], [0.8, 1, -0.08]).at(); }
  glass.at(-57, -85.6, 0).face(0x4a5c62, [-6, 0.1, -0.08], [-6, 2.55, -0.08], [6, 2.55, -0.08], [6, 0.1, -0.08]).at(); for (const x of row(9, 12)) p.block(batten, -57 + x, 0, -85.72, x % 6 ? 0.08 : 0.4, 2.6, 0.14);
  p.box(batten, -63.2, -50.8, 2.55, 3.12, -86.02, -85.62); peacock(p, -61.4, 3.93, -84.6, 300);
  // The hall for visitors: brick under a broad roof with cut corners, a wing of two floors, and a hall across its end.
  const hall: P2[] = [[-48.9, -87.1], [-40.8, -95.6], [-35.8, -90.8], [-16.4, -90.8], [-16.4, -71], [-35.7, -70.5], [-39.7, -66.3], [-41.9, -66.1], [-48.9, -72.5]]; wall(b, hall, eave);
  roof(r, p, [[-50.2, -87.6], [-41.2, -97], [-15, -97], [-15, -64.8], [-41.8, -64.8], [-50.2, -72.2]], eave, [[-40.5, -83.6], [-39.5, -84.6], [-25.6, -84.6], [-25.6, -77.2], [-39.5, -77.2], [-40.5, -78.2]], eave + 3.7); lantern(r, p, glass, -33, -80.9, 14.4, 7, eave + 3.5, 1.5, 1.2);
  wall(b, [[-16.7, -110], [-3.2, -110], [-3.3, -71.1], [-16.7, -71.1]], eave); wall(b, rect(26.2, 13.1, -12.3, -113.85), eave);
  const wing = rect(12.6, 19.4, -9.9, -99.4); p.skirt(batten, wing, 3, wing, 6.1); roof(r, p, rect(15, 21.8, -9.9, -99.4), 6.1, rect(0.04, 9, -9.9, -99.4), 8.6); roof(r, p, rect(16, 24.4, -10, -80.2), eave, rect(0.04, 12, -10, -80.2), eave + 2.9); roof(r, p, rect(28.8, 15.6, -12.3, -113.85), eave, rect(15, 0.04, -12.3, -113.85), eave + 2.9);
  for (const [x, look] of [[-16.2, 270], [-3.6, 90]]) { p.at(x, -99.4, look); for (const u of row(33, 19.2)) strip(p, 0x4b443d, u, 3, 6.1, -0.05); p.at(); glass.at(x, -99.4, look); for (const u of [-7.4, -4.6, -1.4, 1.4, 4.6, 7.4]) { glass.face(0x4a5c62, [u - 0.55, 4.2, -0.1], [u - 0.55, 5.6, -0.1], [u + 0.55, 5.6, -0.1], [u + 0.55, 4.2, -0.1]); } glass.at(); }
  for (const z of [-106, -102.6, -99.2, -95.8]) post(-19.4, z, eave); p.box(0x55463a, -19.6, -19.2, eave - 0.3, eave, -107.4, -92.2); r.face(SHINGLES[0], [-20.2, eave, -107.4], [-16.2, eave + 1.2, -107.4], [-16.2, eave + 1.2, -92], [-20.2, eave, -92]);
  for (const x of [-39.6, -35, -30.4, -25.8, -21.2]) post(x, -95.4, eave); p.box(0x55463a, -41, -16, eave - 0.3, eave, -95.6, -95.2);
  for (const [x, z, look] of [[-31.5, -70.62, 180], [-25.5, -70.8, 180], [-19.5, -70.95, 180], [-13.5, -71.1, 180], [-7.5, -71.1, 180], [-3.3, -76.5, 90], [-3.3, -82.5, 90], [-28.5, -90.8, 0], [-22.5, -90.8, 0], [-48.9, -79.5, 270]] as P3[]) { p.at(x, z, look).box(batten, -1.3, 1.3, 0.9, 2.5, -0.05, 0).box(0x9a9588, -1.4, 1.4, 0.78, 0.9, -0.12, 0).at(); glass.at(x, z, look).face(0x4a5c62, [-1.2, 1, -0.07], [-1.2, 2.42, -0.07], [1.2, 2.42, -0.07], [1.2, 1, -0.07]).at(); }
  // Tables for a picnic in the court behind the gate, each level on its own spot.
  for (const [x, z, a] of [[-48.5, -100.4, 20], [-52.6, -104.2, 70], [-46.4, -105, 100], [-55.2, -99, 130]]) { p.foot = [x, z]; p.at(x, z, a, 0.02).box(0x4b3127, -0.95, 0.95, 0.7, 0.76, -0.4, 0.4); for (const s of sides) { p.box(0x4b3127, -0.95, 0.95, 0.42, 0.47, s * 0.75 - 0.14, s * 0.75 + 0.14); for (const e of [-0.6, 0.6]) p.beam(iron, [e, 0, s * 0.62], [e, 0.7, s * 0.2], 0.03).beam(iron, [e, 0.02, 0], [e, 0.42, s * 0.75], 0.03); } p.at(); }
  p.foot = SOUTHERN;
  const [ax, az] = askew(way, -3.24), cream = '#efe3c4';
  const words = names(lit, '#ffdfae', [['WOODLAND PARK ZOO', cream, 0.25, [ax, 2.67, az], 228, SOUTHERN], ['SOUTH ENTRANCE', cream, 0.14, [ax, 2.4, az], 228, SOUTHERN], ['ZOO STORE', '#a8dc55', 0.34, [-57, 2.83, -86.06], 0, SOUTHERN]]);
  return placed(SOUTHERN, 228, b.of('brick'), r.and(p).of('stone'), glass.of('glass'), words);
}
/** One of the peacocks that walk about the zoo as they like. This one sits on the roof of the shop. */
function peacock(p: Pile, x: number, y: number, z: number, look: number) {
  p.at(x, z, look, y).beam(0x1d4fa0, [0, 0.3, 0.12], [0, 0.36, -0.2], 0.13, 0.09, 6).beam(0x1d4fa0, [0, 0.4, -0.18], [0, 0.74, -0.3], 0.06, 0.035, 5).beam(0x1d4fa0, [0, 0.74, -0.27], [0, 0.76, -0.4], 0.045, 0.01, 5).beam(0x2c7d86, [0, 0.78, -0.29], [0, 0.9, -0.27], 0.01, 0.035, 3);
  p.face(0x2b6b46, [-0.1, 0.38, 0.05], [0.1, 0.38, 0.05], [0.24, 0.12, 1.15], [0, 0.08, 1.4], [-0.24, 0.12, 1.15]).face(0x6f7a34, [-0.06, 0.4, 0.2], [0.06, 0.4, 0.2], [0.14, 0.17, 1.02], [-0.14, 0.17, 1.02]); for (const s of sides) p.beam(0x4a4038, [s * 0.05, 0, 0], [s * 0.05, 0.28, 0.02], 0.012, 0.012, 3); p.at();
}
/** The edges of the way through the slanting gate, in its own frame. */
const OPEN: P2 = [-4.7, 0.55];
/** The lantern on the slanting gate keeps to the gate's own frame. */
function lantern228(r: Pile, p: Pile, glass: Pile, y: number) {
  const box = rect(6.6, 1.7); p.skirt(batten, box, y, box, y + 0.95); roof(r, p, rect(8.2, 3.3), y + 0.95, rect(4.9, 0.02), y + 1.7);
  for (const s of sides) { glass.face(0x3d4c52, [-3.1, y + 0.3, s * 0.88], [-3.1, y + 0.85, s * 0.88], [3.1, y + 0.85, s * 0.88], [3.1, y + 0.3, s * 0.88]); for (const x of row(9, 6.2)) p.block(0x453d35, x, y, s * 0.88, 0.07, 0.95, 0.06); }
}

// ---- The carousel ----

const TURN: P2 = [-156.85, -520.65], APO = 12.95, FLOOR = 0.2, DECK = 0.52;
const facet = (r: number) => ngon(r / Math.cos(pi / 12), 12, pi / 12);
/** Round or flat bodies along a line of points, each with half its width and half its height. One colour, or one for each point. */
function loft(c: number | number[], rings: [P3, number, number][], n: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], index: number[] = [];
  rings.forEach(([p, w, h], i) => { const a = rings[Math.max(0, i - 1)][0], b = rings[Math.min(rings.length - 1, i + 1)][0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz) || 1, t = tone(typeof c === 'number' ? c : c[i]); for (let k = 0; k < n; k++) { const q = (k / n) * tau + pi / n, u = Math.cos(q) * w, v = Math.sin(q) * h; pos.push(p[0] + u, p[1] - (dz / l) * v, p[2] + (dy / l) * v); col.push(...t); if (i) { const m = (i - 1) * n, o = i * n, j = (k + 1) % n; index.push(m + k, m + j, o + j, m + k, o + j, o + k); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals(); return g.toNonIndexed();
}
/** A leaping horse that looks to -z, and what it wears. */
function horse(): [THREE.BufferGeometry[], THREE.BufferGeometry[]] {
  const coat = 0xffffff, mane = 0x9a948c, hoof = 0x3c3835, sock = 0xa8a29a, body: [P3, number, number][] = [[[0, 1.12, 0.64], 0.07, 0.1], [[0, 1.13, 0.48], 0.19, 0.24], [[0, 1.05, -0.02], 0.2, 0.23], [[0, 1.09, -0.36], 0.2, 0.27], [[0, 1.19, -0.6], 0.07, 0.13]];
  const g = [loft(coat, body, 6), loft(coat, [[[0, 1.18, -0.34], 0.125, 0.25], [[0, 1.5, -0.57], 0.085, 0.15], [[0, 1.8, -0.7], 0.056, 0.09]], 5), loft([coat, coat, coat, 0x9c948e], [[[0, 1.87, -0.6], 0.04, 0.05], [[0, 1.78, -0.75], 0.076, 0.105], [[0, 1.6, -0.95], 0.05, 0.062], [[0, 1.47, -1.07], 0.042, 0.046]], 5)];
  const leg = (x: number, line: P2[], w: number[]) => g.push(loft([coat, coat, sock, hoof], line.map(([y, z], i) => [[x, y, z], w[i], w[i]]), 3));
  leg(-0.12, [[1, -0.42], [0.82, -0.72], [0.52, -0.6], [0.42, -0.42]], [0.11, 0.065, 0.045, 0.062]); leg(0.12, [[1, -0.42], [0.74, -0.62], [0.47, -0.88], [0.38, -1.05]], [0.11, 0.065, 0.045, 0.062]);
  leg(-0.13, [[1.02, 0.42], [0.74, 0.54], [0.36, 0.82], [0.2, 0.9]], [0.15, 0.075, 0.045, 0.064]); leg(0.13, [[1.02, 0.42], [0.72, 0.42], [0.32, 0.6], [0.16, 0.64]], [0.15, 0.075, 0.045, 0.064]);
  // A tail and a mane that fly in waves.
  g.push(loft([mane, coat, mane, coat], [[[0, 1.28, 0.58], 0.045, 0.05], [[0.03, 1.31, 0.79], 0.08, 0.09], [[-0.035, 1, 0.95], 0.08, 0.085], [[0.02, 0.64, 1.06], 0.012, 0.02]], 3), loft([mane, coat, mane, coat, mane], [[[0.07, 1.3, -0.18], 0.03, 0.05], [[0.1, 1.5, -0.32], 0.05, 0.11], [[0.085, 1.68, -0.47], 0.055, 0.12], [[0.055, 1.88, -0.6], 0.05, 0.09], [[0.01, 1.95, -0.75], 0.03, 0.04]], 3));
  const small = new Pile(); for (const s of sides) small.face(coat, [s * 0.02, 1.86, -0.63], [s * 0.075, 1.85, -0.65], [s * 0.055, 1.99, -0.63]).face(0x050404, [s * 0.077, 1.79, -0.79], [s * 0.081, 1.825, -0.765], [s * 0.081, 1.8, -0.735], [s * 0.081, 1.77, -0.76]);
  g.push(small.geometry());
  const wear = (c: number, from: number, to: number, k: number): THREE.BufferGeometry => loft(c, (from - to > 0.2 ? [from, (from + to) / 2, to] : [from, to]).map((z) => { const i = Math.max(1, body.findIndex(([p]) => p[2] <= z)), [a, aw, ah] = body[i - 1], [b, bw, bh] = body[i], t = (z - a[2]) / (b[2] - a[2]); return [[0, a[1] + (b[1] - a[1]) * t + 0.012, z], (aw + (bw - aw) * t) * k, (ah + (bh - ah) * t) * k]; }), 6);
  const strap = 0x8a4a34, tack = [wear(0xffffff, 0.34, -0.26, 1.07), wear(0xe0b850, 0.385, 0.34, 1.1),  loft(0x7a2a1c, [[[0, 1.38, 0.26], 0.17, 0.1], [[0, 1.33, 0.05], 0.16, 0.06], [[0, 1.4, -0.16], 0.13, 0.09]], 5), loft(strap, [[[0, 1.605, -0.935], 0.059, 0.071], [[0, 1.585, -0.957], 0.056, 0.067]], 5), loft(strap, [[[0, 1.855, -0.685], 0.074, 0.088], [[0, 1.835, -0.71], 0.077, 0.096]], 5)];
  return [g, tack];
}
const COATS = [0xe9dfc8, 0x7d3a1d, 0x211d1d, 0x7c8289, 0xb98148, 0xf1ece2, 0x5a2a17, 0x9aa0a4], CLOTHS = [0xa3102a, 0x1c4a9c, 0x1f7a3a, 0xd07c12, 0x6a2c80, 0x148a98, 0xbc2a66];
/** Eighteen rows of three. Two chariots take the place of six horses, so there are 48. */
const HERD: { a: number; r: number; k: number }[] = Array.from({ length: 54 }, (_, i) => ({ a: (Math.floor(i / 3) / 18) * tau, r: [6.85, 5.65, 4.5][i % 3], k: i })).filter(({ k }) => Math.floor(k / 3) % 9 !== 4);

/** Clear panes, which mirror the sky by day and glow a little from inside at night. */
function panes(g: Pile) { const o = new THREE.Mesh(g.geometry(), new THREE.MeshStandardMaterial({ color: 0xa9b8ba, metalness: 0.85, roughness: 0.08, transparent: true, opacity: 0.27, depthWrite: false, side: THREE.DoubleSide, emissive: 0xffb866, emissiveIntensity: 0 })); o.name = 'panes'; return o; }
/** The frame of the painted scenes: straight sides under a round top. */
const arch = (k: number): P2[] => ([[-0.6, 3.44], [-0.6, 3.92], [-0.46, 4.15], [-0.2, 4.27], [0.2, 4.27], [0.46, 4.15], [0.6, 3.92], [0.6, 3.44]] as P2[]).map(([x, y]) => [x * k, 3.86 + (y - 3.86) * k]);
function carousel() {
  const p = new Pile(), lit = new Pile(), t = new Pile(), bulbs = new Pile(), clear = new Pile(), at = (q: Pile, n: number) => q.at(0, 0, n * 30), half = APO * Math.tan(pi / 12), open = [4, 5, 6, 7, 9], frame = 0x241f1f, bars = 0x5b2129;
  const pane = (x0: number, x1: number, y0: number, y1: number, z: number) => clear.face(0, [x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]), bulb = (q: Pile, x: number, y: number, z: number) => q.turned(0xffedc4, [[0.045, y], [0, y - 0.11]], x, z, 3);
  p.turned(0x8f8c85, [[13.3, -1.4], [13.3, FLOOR - 0.05]], 0, 0, 24).sheet(0x9a9790, ngon(13.3, 24), FLOOR);
  for (let n = 0; n < 12; n++) {
    at(p, n); at(clear, n); const z = -APO;
    p.box(frame, half - 0.17, half + 0.17, -0.4, 4.35, z - 0.17, z + 0.17).box(frame, -half, half, 4.1, 4.45, z - 0.12, z + 0.12).box(frame, -half, half, 3.3, 3.42, z - 0.08, z + 0.08);
    for (const u of row(7, half * 2)) p.beam(frame, [u, 3.4, z], [u, 4.1, z], 0.03, 0.03, 3);
    pane(-half, half, 3.42, 4.1, z);
    if (n === 1 || n === 2) { p.box(0xb5ab9b, -half, half, FLOOR, 3.3, z - 0.1, z + 0.1); continue; }
    for (const s of sides) { const a = Math.min(s * 1.85, s * half), b = Math.max(s * 1.85, s * half); p.box(frame, s * 1.85 - 0.08, s * 1.85 + 0.08, FLOOR, 3.35, z - 0.1, z + 0.1).box(frame, a, b, FLOOR, FLOOR + 0.18, z - 0.1, z + 0.1); p.beam(frame, [s * 2.6, FLOOR, z], [s * 2.6, 3.3, z], 0.03); for (const y of [1, 1.75, 2.5]) p.beam(frame, [s * 1.85, y, z], [s * half, y, z], 0.026, 0.026, 3); pane(a, b, FLOOR + 0.18, 3.3, z); }
    // A door that rolls up under the roof: down it is a grid of panes, up there is only a rail.
    if (open.includes(n)) { for (const y of [0.6, 1.15]) p.beam(iron, [-1.8, FLOOR + y, z], [1.8, FLOOR + y, z], 0.025); for (const u of row(15, 3.4)) p.face(iron, [u - 0.012, FLOOR, z], [u - 0.012, FLOOR + 1.15, z], [u + 0.012, FLOOR + 1.15, z], [u + 0.012, FLOOR, z]); for (const y of [2.6, 2.95]) p.beam(bars, [-1.8, 3.2, z + y * 0.7], [1.8, 3.2, z + y * 0.7], 0.035); }
    else { for (const u of row(4, 3.6)) p.box(bars, u - 0.04, u + 0.04, FLOOR, 3.3, z - 0.04, z + 0.04); for (let k = 0; k <= 5; k++) p.beam(bars, [-1.8, FLOOR + k * 0.61 + 0.04, z], [1.8, FLOOR + k * 0.61 + 0.04, z], 0.05); pane(-1.8, 1.8, FLOOR, 3.3, z); }
  }
  p.at();
  // Two broad roofs with a band of windows between them, and a cap. The seams of the metal run down to the eaves.
  const metal = 0x5d5f60, dark = 0x2d2b2b, pale = 0xcfcabd;
  for (const [r0, y0, r1, y1, e] of [[14.3, 4.42, 7.6, 6.2, 0.26], [8.5, 7, 4.5, 8.05, 0.2], [4.9, 8.62, 0.6, 9.3, 0.16]]) {
    p.skirt(metal, facet(r0), y0 + e, facet(r1), y1 + e).skirt(dark, facet(r0), y0, facet(r0), y0 + e).skirt(pale, facet(r0), y0, facet(r1 - 0.1), y1);
    for (let n = 0; n < 12; n++) { at(p, n); const w0 = r0 * Math.tan(pi / 12), w1 = r1 * Math.tan(pi / 12); for (const u of row(r0 > 9 ? 9 : 5, 2)) if (Math.abs(u) < 0.99) { const a: P3 = [u * w0, y0 + e, -r0], b: P3 = [u * w1, y1 + e, -r1]; p.face(0x75777a, [a[0], a[1], a[2]], [a[0], a[1] + 0.06, a[2]], [b[0], b[1] + 0.06, b[2]], [b[0], b[1], b[2]]); } p.beam(0x75777a, [w0, y0 + e + 0.02, -r0], [w1, y1 + e + 0.02, -r1], 0.06, 0.06, 3); }
    p.at(); const count = Math.round(r0 * 0.62); for (let n = 0; n < 12; n++) { at(lit, n); for (let k = 0; k < count; k++) { const w = r0 * Math.tan(pi / 12); bulb(lit, -w + (2 * w * k) / count, y0, -r0 - 0.03); } } lit.at();
  }
  for (const [r, y0, y1] of [[7.55, 6.1, 7.05], [4.45, 8, 8.65]]) for (let n = 0; n < 12; n++) { at(p, n); at(clear, n); const w = r * Math.tan(pi / 12); for (const q of [r, r - 0.2]) pane(-w, w, y0, y1, -q); for (const u of row(r > 5 ? 6 : 4, w * 2)) p.face(frame, [u - 0.045, y0, -r - 0.02], [u - 0.045, y1, -r - 0.02], [u + 0.045, y1, -r - 0.02], [u + 0.045, y0, -r - 0.02]); }
  p.at(); clear.at();
  p.skirt(dark, ngon(0.6, 12), 9.3, ngon(0.6, 12), 9.7).turned(metal, [[0.8, 9.7], [0, 9.95]], 0, 0, 12);
  // Sun panels on the south side.
  for (const n of [5, 6, 7]) { at(p, n); const on = (u: number, s: number): P3 => [u, 4.8 + s * (6.2 - 4.42) / 6.7, -14.3 + s]; for (const s of [1.1, 2.9, 4.7]) { const w = n === 6 ? 2.6 - s * 0.22 : 2.4 - s * 0.24; for (let u = -w; u < w - 0.9; u += 1.05) p.face(0x18233c, on(u, s), on(u + 1, s), on(u + 1, s + 1.65), on(u, s + 1.65)); } } p.at();
  annex(p, lit, clear, bulb);
  machine(t, bulbs, bulb);
  const turn = group(t.of('paint'), bulbs.at().lit(0xffca78)), herd = horse().map((g, i) => { const one = made(g, 'paint'), m = new THREE.InstancedMesh(one.geometry, one.material, HERD.length); m.userData.flood = one.userData.flood; m.castShadow = true; HERD.forEach((h, k) => m.setColorAt(k, ink.set(i ? CLOTHS[(h.k * 5 + (h.k >> 2)) % 7] : COATS[(h.k * 3 + (h.k >> 3)) % 8]))); return m; });
  herd[0].name = 'horses'; herd[1].name = 'tack'; turn.add(...herd); turn.name = 'turn'; leap(turn, 0); const g = group(p.of('paint'), lit.lit(0xffcf8a), turn, panes(clear)); g.position.set(TURN[0], 0, TURN[1]);
  return placed(TURN, 180, g);
}
type Bulb = (q: Pile, x: number, y: number, z: number) => void;
/** Rooms for tickets and parties, which lean against the north-east side: paned doors and windows under a long eave with a string of lights. */
function annex(p: Pile, lit: Pile, clear: Pile, bulb: Bulb) {
  const M = ([x, z]: P2): P2 => [x - TURN[0], z - TURN[1]], dark = 0x2d2b2b, frame = 0x3a2a22, ring = ([[-145.1, -517.5], [-140.3, -516.6], [-140.3, -525.1], [-145, -532.9], [-152.6, -536.7], [-153.4, -533.3], [-147.3, -529.8], [-143.9, -524]] as P2[]).map(M), eaves = ([[-144.8, -516.8], [-139.5, -515.8], [-139.5, -525.3], [-144.5, -533.6], [-152.3, -537.7], [-153.4, -533.6], [-147.4, -529.9], [-143.9, -524]] as P2[]).map(M);
  p.skirt(0xada291, ring, -1.2, ring, 3.1).skirt(dark, eaves, 3.1, eaves, 3.32).sheet(0x55585a, eaves, 3.33).sheet(0xc4bba9, eaves, 3.1);
  // Along each outer wall, from its left end: doors that open in the middle, and windows. [middle, half the width, sill]
  const openings: Record<number, number[][]> = { 0: [], 1: [[-2.2, 1, 0], [1.9, 1, 0]], 2: [[-2.4, 0.95, 0.95], [0.4, 0.95, 0.95], [3, 0.6, 0]], 3: [[-1.7, 0.95, 0.95], [1.9, 0.95, 0]] };
  for (const [i, list] of Object.entries(openings)) {
    const [x, z] = ring[+i], [u, v] = ring[+i + 1], long = Math.hypot(u - x, v - z), look = Math.atan2(v - z, u - x) / rad + 180, mid: P2 = [(x + u) / 2, (z + v) / 2]; for (const q of [p, lit, clear]) q.at(...mid, look);
    p.box(0x5a5148, -long / 2 - 0.05, long / 2 + 0.05, -1.2, 0.62, -0.06, 0.02).box(0x85796a, -long / 2 - 0.02, long / 2 + 0.02, 2.55, 2.66, -0.04, 0.02).beam(dark, [long / 2 - 0.12, 0, -0.1], [long / 2 - 0.12, 3.1, -0.1], 0.045, 0.045, 5);
    for (let k = 1; k * 0.32 + 0.62 < 2.5; k++) { const y = 0.62 + k * 0.32; p.face(0x8b8070, [-long / 2, y, -0.012], [long / 2, y, -0.012], [long / 2, y + 0.02, -0.012], [-long / 2, y + 0.02, -0.012]); }
    for (const [a, w, sill] of list) {
      const low = sill || 0.12, high = 2.42, cols = Math.round(w / 0.32), rows = sill ? 2 : 4; p.box(frame, a - w - 0.08, a + w + 0.08, low - 0.08, high + 0.08, -0.11, 0); p.face(0x15191b, [a - w, low, -0.115], [a - w, high, -0.115], [a + w, high, -0.115], [a + w, low, -0.115]); clear.face(0, [a - w, low, -0.13], [a - w, high, -0.13], [a + w, high, -0.13], [a + w, low, -0.13]);
      for (let k = 1; k < cols * 2; k++) { const m = a - w + (k * w) / cols, d = k === cols && !sill ? 0.07 : 0.025; p.face(frame, [m - d, low, -0.14], [m - d, high, -0.14], [m + d, high, -0.14], [m + d, low, -0.14]); }
      for (let k = 1; k < rows; k++) { const y = low + ((high - low) * k) / rows, d = !sill && k === 1 ? 0.09 : 0.025; p.face(frame, [a - w, y - d, -0.14], [a + w, y - d, -0.14], [a + w, y + d, -0.14], [a - w, y + d, -0.14]); }
      lit.block(0xffe7bd, a, 2.72, -0.16, 0.34, 0.09, 0.14);
    }
  }
  for (const q of [p, lit, clear]) q.at();
  for (let i = 0; i < 4; i++) { const [x, z] = eaves[i], [u, v] = eaves[i + 1], n = Math.round(Math.hypot(u - x, v - z) / 0.8); for (let k = 0; k < n; k++) bulb(lit, x + ((u - x) * k) / n, 3.08, z + ((v - z) * k) / n); }
}
/** The machine itself: a deck of polished boards, the drum in the middle, and beams that carry the poles. */
function machine(t: Pile, bulbs: Pile, bulb: Bulb) {
  const cream = 0xe9d8a8, gold = 0xb27f22, teal = 0x17706c, brass = 0xc4912c;
  for (let k = 0; k < 36; k++) { const a = (k / 36) * tau, b = ((k + 1) / 36) * tau, on = (r: number, q: number): P3 => [Math.cos(q) * r, DECK, Math.sin(q) * r]; t.face([0x38160a, 0x3f1a0c, 0x331308][k % 3], on(2.7, a), on(7.6, a), on(7.6, b), on(2.7, b)); } t.turned(0xcfae14, [[7.6, DECK - 0.22], [7.66, DECK]], 0, 0, 36).turned(0x5a2a1c, [[7.45, FLOOR], [7.45, DECK - 0.1]], 0, 0, 24);
  const sky = (y: number) => (y < 3.7 ? 0xd9c79c : y < 4 ? 0xa9bcb8 : 0x6f95ae);
  for (let k = 0; k < 12; k++) {
    const w = 2.6 * Math.tan(pi / 12), v = 3.15 * Math.tan(pi / 12); t.at(0, 0, k * 30);
    t.box(k % 2 ? 0xc08a1c : teal, -w, w, DECK, 3.2, -2.6, -2.5, false).box(k % 2 ? 0xaeb9bd : cream, -w + 0.14, w - 0.14, 1.35, 2.75, -2.64, -2.6, false).box(0x8d2430, -w - 0.05, -w + 0.05, DECK, 3.2, -2.68, -2.56, false);
    // Above it painted scenes in arched frames of gold, with bulbs around them and a green shield below.
    t.box(cream, -v, v, 3.15, 4.45, -3.15, -3.05).box(0x274a86, -v, v, 4.4, 4.56, -3.2, -3.1).face(cream, [-v, 3.16, -3.14], [v, 3.16, -3.14], [v * 0.62, 2.98, -3.14], [0, 2.86, -3.14], [-v * 0.62, 2.98, -3.14]);
    t.face(gold, ...arch(1.1).map(([x, y]): P3 => [x, y, -3.16])); const at = arch(1).map(([x, y]): P3 => [x, y, -3.172]); t.face(at.map(([, y]) => sky(y)), ...at);
    const h = (i: number) => hash(k, i), s = k % 2 ? 1 : -1; t.face([0x6d8c86, 0x7d998f, 0x8aa39a, 0x54745f, 0x54745f], [-0.6, 3.7 + 0.12 * h(1), -3.178], [-0.1 * s, 3.92 + 0.18 * h(2), -3.178], [0.6, 3.72 + 0.12 * h(3), -3.178], [0.6, 3.5, -3.178], [-0.6, 3.5, -3.178]);
    t.face([0x33521f, 0x55702f, 0x6f8238, 0x3c5a24, 0x2c4519], [-0.6, 3.62 + 0.08 * h(4), -3.184], [-0.05, 3.66 + 0.06 * h(5), -3.184], [0.6, 3.57 + 0.1 * h(6), -3.184], [0.6, 3.44, -3.184], [-0.6, 3.44, -3.184]); if (k % 3) t.face([0x9fbcc0, 0x6b93a0, 0x4e7785, 0x7fa4ac], [s * 0.1, 3.6, -3.19], [s * 0.34, 3.58, -3.19], [s * 0.52, 3.46, -3.19], [s * 0.02, 3.46, -3.19]);
    for (const [x, r] of [[-s * 0.42, 0.17], [-s * 0.24, 0.11]]) t.face([0x2c4a1c, 0x3f6126, 0x5a7a34, 0x36551f, 0x1d3312], [x - r, 3.62, -3.196], [x - r * 0.7, 3.62 + r * 1.3, -3.196], [x + r * 0.2, 3.62 + r * 1.9, -3.196], [x + r, 3.62 + r * 0.8, -3.196], [x + r * 0.7, 3.56, -3.196]);
    if (k % 4 === 1) t.face(0xe2d6bd, [0.16, 3.62, -3.197], [0.16, 3.72, -3.197], [0.34, 3.72, -3.197], [0.34, 3.62, -3.197]).face(0x7a3226, [0.13, 3.72, -3.198], [0.2, 3.8, -3.198], [0.31, 3.8, -3.198], [0.37, 3.72, -3.198]);
    t.face(0x2f4a2a, [-0.4, 3.12, -3.15], [0, 3.2, -3.15], [0.4, 3.12, -3.15], [0.24, 3, -3.15], [-0.24, 3, -3.15]).face(gold, [-0.2, 3.11, -3.156], [0, 3.15, -3.156], [0.2, 3.11, -3.156], [0, 3.04, -3.156]);
    bulbs.at(0, 0, k * 30); for (const [x, y] of arch(1.2)) bulb(bulbs, x, y + 0.05, -3.2); for (const u of [-0.3, 0, 0.3]) bulb(bulbs, u, 3.44, -3.2);
  }
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * tau + tau / 36, c = Math.cos(a), s = Math.sin(a), b = a + tau / 18; t.at(); bulbs.at(); t.beam(cream, [c * 3, 4.5, s * 3], [c * 7.6, 4.38, s * 7.6], 0.085, 0.07);
    for (const r of [4.2, 5.2, 6.2, 7.1]) bulb(bulbs, c * r, 4.36, s * r);
    // The crown around the edge, cut in scallops, with bulbs along it.
    const on = (q: number, r: number, y: number): P3 => [Math.cos(q) * r, y, Math.sin(q) * r]; t.face(cream, on(a, 7.75, 3.62), on(a, 7.95, 4.5), on(b, 7.95, 4.5), on(b, 7.75, 3.62)).beam(gold, on(a, 7.96, 4.5), on(b, 7.96, 4.5), 0.05).beam(0x9c2a38, on(a, 7.86, 3.98), on(b, 7.86, 3.98), 0.03, 0.03, 3);
    for (let j = 0; j < 4; j++) { const q = a + ((b - a) * j) / 4, e = a + ((b - a) * (j + 1)) / 4; t.face(cream, on(q, 7.75, 3.63), on((q * 3 + e) / 4, 7.73, 3.48), on((q + e) / 2, 7.72, 3.43), on((q + e * 3) / 4, 7.73, 3.48), on(e, 7.75, 3.63)); bulb(bulbs, ...on((q + e) / 2, 7.89, 3.76)); }
  }
  for (const { a, r } of HERD) t.beam(brass, [Math.cos(a) * r, DECK, Math.sin(a) * r], [Math.cos(a) * r, 4.42, Math.sin(a) * r], 0.027, 0.027, 3);
  for (const k of [4, 13]) { const a = (k / 18) * 360 + 90; t.at(Math.cos((a - 90) * rad) * 5.65, Math.sin((a - 90) * rad) * 5.65, a - 90, DECK); for (const s of sides) t.face(k > 9 ? 0x2a5ca8 : 0xa8283a, [s * 1.1, 0.1, 0.8], [s * 1.1, 1.35, 0.85], [s * 1.1, 0.95, 0.3], [s * 1.1, 0.7, -0.3], [s * 1.1, 1, -0.85], [s * 1.1, 0.55, -1.05], [s * 1.1, 0.1, -0.7]).beam(gold, [s * 1.12, 1.35, 0.85], [s * 1.12, 0.72, -0.3], 0.04).beam(gold, [s * 1.12, 0.72, -0.3], [s * 1.12, 1, -0.88], 0.04); t.box(0x7a2a1c, -1.05, 1.05, 0.1, 0.5, 0.2, 0.75).box(0x7a2a1c, -1.05, 1.05, 0.5, 1.15, 0.65, 0.78); }
}
const M4 = new THREE.Matrix4();
/** The outer horses stand on the deck, the two inner rows go up and down. */
function leap(turn: THREE.Object3D, time: number) {
  const both = [turn.getObjectByName('horses'), turn.getObjectByName('tack')] as THREE.InstancedMesh[];
  HERD.forEach(({ a, r, k }, i) => { const c = Math.cos(a), s = Math.sin(a), y = DECK - 0.1 + (k % 3 ? 0.2 + 0.2 * Math.sin(time * 1.9 + k * 2.1) : 0.02); M4.set(c, 0, -s, c * r, 0, 1, 0, y, s, 0, c, s * r, 0, 0, 0, 1); for (const m of both) m.setMatrixAt(i, M4); });
  for (const m of both) m.instanceMatrix.needsUpdate = true;
}

const look: Doing[] = ['standL', 'hip', 'snap', 'clasp', 'pockets'], chat: Doing[] = ['talk', 'standR', 'folded', 'drink'], sit: Doing[] = ['sit', 'sitText', 'sitCup', 'sitTalk'];
const VISITORS: Stay[] = [[46.3, -62.4, 95, look], [46.2, -61.2, 60, chat], [59.9, -70, 270, look], [46.8, -30, 95, ['snap', 'standL']], [58.4, -21.4, 260, look], [59.4, -21, 280, chat], [70, -48.2, 85, look], [71.2, -47.7, 265, chat], [25.8, -44, 70, look], [44, -48.6, 90, sit, 0.06], [61.9, -49.7, 270, sit, 0.06], [48.4, 10, 0, sit, 0.06], [47.5, 10, 0, ['sitTalk', 'sit'], 0.06], [83.3, -48.4, 270, ['clasp', 'standL', 'snap'], 0.15]];
const QUEUE: Stay[] = [[-226.4, -413.6, 280, chat], [-228.2, -413.6, 260, look], [-230.2, -413.5, 275, ['standL', 'read']], [-231.8, -414.9, 100, chat], [-230.6, -415, 280, chat], [-236.6, -407.2, 180, ['standL', 'hip']], [-233.4, -407.3, 180, ['standR', 'clasp']], [-216.8, -416.4, 80, ['snap', 'hip']], [-222, -421.4, 90, ['read', 'pockets']], [-213.6, -411.6, 280, ['hip', 'talk']]];
const ARRIVING: Stay[] = [[-76.6, -80.9, 60, look], [-75.5, -80.4, 300, chat], [-77.4, -88.5, 48, ['standL', 'read']], [-76.2, -87.2, 60, ['clasp', 'hip']], [-70.9, -74.4, 280, ['read', 'standL']], [-51.9, -104.45, 250, ['sitCup', 'sitTalk']], [-53.3, -103.95, 70, ['sitTalk', 'sit']]];
const WATCHING: Stay[] = [[-158.2, -506.6, 0, look], [-156.8, -506.4, 5, ['snap', 'standL']], [-164.6, -509.2, 30, chat], [-165.6, -508.3, 60, chat], [-149.6, -508, 330, ['hip', 'clap', 'standR']], [-171.6, -520, 90, look]];

const lightsOn = (o: THREE.Object3D, night: number, power: number, warm: number) => { shine(o, night, power); flood(o, night, 0xffc98c, warm, 9); };
const POOLS = [rect(POOL.w + 4.4, POOL.d + 4.4, POOL.x, POOL.z), ngon(5.5, 12, 0, ...ROUND)];

export const WOODLAND_PARK: Landmark[] = [
  { name: 'Woodland Park Rose Garden', ...home(GARDEN), look: 0, build: roseGarden, spots: holes(GARDEN, 0, [[52.2, 3.4, 4], [BOWER[0], BOWER[1], 2]]),
    body: bodies(GARDEN, 0, [...POOLS, ngon(2.2, 8, pi / 8, ...BOWER), rect(9, 1.1, 52.4, -90.2), ...PIERS.map(([x, z]) => rect(1, 1, x, z)), barrier([10.2, -57.8], [10.2, -51.8]), barrier([10.2, -45.6], [10.2, -39.6]), ...LAMPS.map(([x, z]) => rect(0.4, 0.4, x, z)), ...BENCHES.map(([x, z]) => rect(1.7, 1.7, x, z))]),
    fit: settle(GARDEN, [[20, -80], [80, -80], [52, -69], [20, -40], [80, -40], [30, -15], [70, -15], [52, 0], [53, 11]], [[48.4, 57.6, -76.6, -62.6], [49, 56.4, -52.4, -45.2]]), move(o, time, night) { lightsOn(o, night, 2.2, 0.12); const j = o.getObjectByName('jet') as THREE.Mesh; j.position.y = 0; j.scale.y = 1; (j.material as THREE.MeshStandardMaterial).opacity = 0.4 + 0.07 * Math.sin(time * 7.3) * Math.sin(time * 3.1); (j.material as THREE.MeshStandardMaterial).emissiveIntensity = night * 0.5; }, visit: folk(GARDEN, VISITORS) },
  { name: 'Woodland Park Zoo – West Gate', ...home(WEST), look: 0, build: westGate, spots: holes(WEST, 0, [[-230.3, -403.6, 6], [-197, -429.5, 6]]),
    body: bodies(WEST, 0, [[[X0, FRONT], [-240, FRONT], [-240, FRONT + 2], [-231, FRONT + 2], [-231, FRONT], [X1, FRONT], [X1, BACK], [X0, BACK]], rect(1.8, 4.3, -211.6, -416.1), rect(1.8, 9.8, -211.6, -423.1), STORE, ...[-240, -235.5, -231, -219].map((x) => rect(0.3, 0.3, x, FRONT - 2.4)), ...[-412.9, -414.3, -415.7].map((z, i) => barrier([-233.7 + (i === 1 ? 0.9 : 0), z], [-224.3 + (i === 1 ? 0.9 : 0), z]))]),
    fit: settle(WEST, [[-250, -409], [-240, -408], [-233, -414], [-224, -414], [-212, -417], [-212, -427], [-212, -435], [-190, -428]]), move: (o, _time, night) => lightsOn(o, night, 1.6, 0.34), visit: folk(WEST, QUEUE) },
  { name: 'Woodland Park Zoo – South Gate', ...home(SOUTHERN), look: 228, build: southGate, spots: holes(SOUTHERN, 228, [[-71, -88.7, 3], [-59.4, -76.5, 5], [-24, -93, 9]]),
    body: bodies(SOUTHERN, 228, [...[[-6.9, OPEN[0]], [OPEN[1], 6.9]].map(([a, b]) => rect(b - a, 5, (a + b) / 2, 0).map(([u, v]) => askew(u, v))), [[-68.5, -82.1], [-68.5, -67.4], [-50.2, -67.4], [-50.2, -85.6], [-64.5, -85.6]], [[-48.9, -87.1], [-40.8, -95.6], [-35.8, -90.8], [-16.7, -90.8], [-16.7, -107.3], [-25.4, -107.3], [-25.4, -120.4], [0.8, -120.4], [0.8, -110.2], [-3.2, -110.2], [-3.3, -71.1], [-16.2, -71.1], [-35.7, -70.5], [-39.7, -66.3], [-41.9, -66.1], [-48.9, -72.5]]]),
    fit: settle(SOUTHERN, [[-30, -69], [-60, -66], [-30, -95], [-46, -105], [-55, -99], [-20, -106], [-74, -83], [-67, -90]]), move: (o, _time, night) => lightsOn(o, night, 1.8, 0.22), visit: folk(SOUTHERN, ARRIVING) },
  { name: 'Woodland Park Zoo – Historic Carousel', ...home(TURN), look: 180, build: carousel, spots: holes(TURN, 180, [[-155, -521.6, 6]]),
    body: bodies(TURN, 180, [facet(13.2).map(([x, z]): P2 => [x + TURN[0], z + TURN[1]]), [[-145.1, -517.5], [-140.3, -516.6], [-140.3, -525.1], [-145, -532.9], [-152.6, -536.7], [-153.4, -533.3], [-147.3, -529.8], [-143.9, -524]]]),
    move(o, time, night) { const t = o.getObjectByName('turn')!; ((o.getObjectByName('panes') as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night * 0.55; t.rotation.y = time * 0.42; leap(t, time); lightsOn(o, night, 2.4, 0.16); shine(t, 0.35 + 0.65 * night, 2.2); flood(t, 0.12 + 0.88 * night, 0xffc98c, 0.75, 30); }, visit: folk(TURN, WATCHING) },
];
