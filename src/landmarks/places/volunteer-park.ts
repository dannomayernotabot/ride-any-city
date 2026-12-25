import * as THREE from 'three';
import { clamp, hash } from '../../shared/geo';
import { place } from '../../scene/many';
import { Act, dress, type Dress, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { HOLDS } from '../../scene/walkers';
import { waterMaterial } from '../../scene/water';
import { bit } from '../../scene/wear';
import type { World } from '../../world';
import type { Landmark } from '../index';
import { box, dye, flood, group, join, lathe, lights, made, type Made, ngon, type P2, type P3, type Parts, plate, prism, rect, rod, shine } from '../kit';
import { fell } from '../fell';

// Volunteer Park. All numbers are metres east and south of one point in the park, as OpenStreetMap shows it. The water tower, the
// Conservatory, the art museum and the Black Sun stand in capitol.ts. Here is what lies between them: the reservoir of 1901 with its
// cracked rim, fence and gatehouse, the overlook, the lily ponds, the globe lamps, benches and tubs, the statue circle, the amphitheater
// and the dahlias.
const LAT = 47.6302, LON = -122.3155, pi = Math.PI, tau = pi * 2, sides = [-1, 1];
const iron = 0x121415, bronze = 0x574e42, pale = 0xbdb6a6, damp = 0x57534a, rust = 0x7c4527;
const spot = ([x, z]: P2) => ({ lat: LAT - z / 111319.5, lon: LON + x / (111319.5 * Math.cos((LAT * pi) / 180)) });
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);
const oval = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 8) => dye(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)).scale(w, h, d).translate(x, y, z), c);
/** A bar without ends. */
function line(a: P3, b: P3, r: number, c: number, t = r, n = 4) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return dye(new THREE.CylinderGeometry(t, r, d.length(), n, 1, true).applyQuaternion(q).translate(p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2), c);
}
const row = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : i / (n - 1) - 0.5) * w);
/** Splits long sides. */
const fine = (p: P2[], most: number, closed = false) => p.flatMap((a, i): P2[] => {
  if (!closed && i === p.length - 1) return [a];
  const b = p[(i + 1) % p.length], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / most));
  return Array.from({ length: k }, (_, j) => [a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
});

// ---- How things stand on the land ----

/** Height of the land above the middle of the model. */
type Ground = (x: number, z: number) => number;
type Land = (x: number, z: number) => number | null;
/** What a part stands on: a height that is known only when the land is there. */
type Foot = (g: Ground) => number;
const feet = new Map<string, Foot>();
const at = (x: number, z: number): Foot => { const k = `${x.toFixed(2)},${z.toFixed(2)}`; let f = feet.get(k); if (!f) feet.set(k, (f = (g) => g(x, z))); return f; };
/** Everything of one part stands on one spot. Copies of a part share their notes until then. */
const on = (foot: Foot, ...parts: Parts) => { for (const g of parts) g.userData = { ...g.userData, foot }; return parts; };
/** A corner of a skin: where it is, what it stands on, and how much of that height it takes over. */
type Corner = [x: number, y: number, z: number, foot?: Foot, share?: number];
type Quad = [Corner, Corner, Corner, Corner, colour: number];
/** Loose quads, their corners in turn. */
function quads(all: Quad[]) {
  const pos: number[] = [], rgb: number[] = [], stands: ([Foot, number] | null)[] = [], c = new THREE.Color();
  for (const [a, b, d, e, colour] of all) { c.set(colour); for (const q of [a, b, d, a, d, e]) { pos.push(q[0], q[1], q[2]); rgb.push(c.r, c.g, c.b); stands.push(q[3] ? [q[3], q[4] ?? 1] : null); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3)); g.computeVertexNormals();
  g.userData.stands = stands; return g;
}
/** Stretches a skin over rows of corners. */
const skin = (rows: Corner[][], colour: (row: number, k: number) => number) => quads(rows.slice(1).flatMap((row, i) => row.slice(1).map((d, k): Quad => [rows[i][k], row[k], d, rows[i][k + 1], colour(i, k)])));
/** A thin bar whose ends may stand on different spots. */
function stick(out: Quad[], a: Corner, b: Corner, r: number, colour: number, n = 4) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.7 ? 1 : 0, Math.abs(d.y) > 0.7 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
  const at = (q: Corner, k: number): Corner => { const c = Math.cos((k / n) * tau) * r, s = Math.sin((k / n) * tau) * r; return [q[0] + u.x * c + v.x * s, q[1] + u.y * c + v.y * s, q[2] + u.z * c + v.z * s, q[3], q[4]]; };
  for (let k = 0; k < n; k++) out.push([at(a, k), at(b, k), at(b, k + 1), at(a, k + 1), colour]);
}
/** Leaves out the faces that nobody sees. hide: told by the way they look. */
function bare(from: THREE.BufferGeometry, hide: (x: number, y: number, z: number) => boolean) {
  const g = from.index ? from.toNonIndexed() : from, p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c).normalize(); if (!hide(b.x, b.y, b.z)) keep.push(i, i + 1, i + 2); }
  for (const name of Object.keys(g.attributes)) { const q = g.attributes[name], n = q.itemSize; g.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from({ length: n }, (_, k) => q.array[i * n + k])), n)); }
  return g;
}
const under = (_x: number, y: number) => y < -0.9, behind = (_x: number, _y: number, z: number) => z > 0.9;
/** Lets light run smoothly around a round wall, or around one with round ends and a middle line of half length h. */
function rounded(g: THREE.BufferGeometry, x = 0, z = 0, h = 0) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > 0.7) continue;
    const u = p.getX(i) - x, a = u - clamp(u, -h, h), b = p.getZ(i) - z, l = Math.hypot(a, b) || 1, s = Math.sign(a * n.getX(i) + b * n.getZ(i)); n.setXYZ(i, (s * a) / l, 0, (s * b) / l);
  }
  g.userData.round = true; return g;
}
/** The way out at each corner of a line whose outside lies to the left. */
const ways = (p: P2[], closed: boolean) => {
  const n = p.length, side = p.map(([x, z], i): P2 => { const j = closed ? (i + 1) % n : Math.min(i + 1, n - 1), k = j === i ? i - 1 : i, [a, b] = p[k], [u, v] = p[j === i ? i : j], l = Math.hypot(u - a, v - b) || 1; return j === i ? [(v - b) / l, (a - u) / l] : [(v - z) / l, (x - u) / l]; });
  return side.map(([x, z], i): P2 => { const [u, v] = side[closed ? (i + n - 1) % n : Math.max(0, i - 1)], k = 1 + x * u + z * v; return [(x + u) / k, (z + v) / k]; });
};
/** Pulls a profile (metres out from the line, height) along a line. */
function swept(p: P2[], profile: P2[], foot: (i: number) => Foot, colour: (i: number, k: number) => number, closed = false) {
  const out = ways(p, closed), rows = p.map(([x, z], i): Corner[] => profile.map(([d, y]) => [x + out[i][0] * d, y, z + out[i][1] * d, foot(i)]));
  return skin(closed ? [...rows, rows[0]] : rows, colour);
}
/** One geometry out of many parts, which remembers what each of them stands on. */
function laid(parts: Parts) {
  const g = join(parts), p = g.attributes.position, n = p.count, all: Foot[] = [], ids = new Map<Foot, number>(), which = new Uint16Array(n), share = new Float32Array(n), loose: number[] = [];
  const id = (f: Foot) => { let k = ids.get(f); if (k === undefined) { ids.set(f, (k = all.length)); all.push(f); } return k; };
  let i = 0;
  for (const part of parts) {
    const { foot, stands, round } = part.userData as { foot?: Foot; stands?: ([Foot, number] | null)[]; round?: boolean }, whole: [Foot, number] | null = foot ? [foot, 1] : null;
    for (let k = 0; k < part.attributes.position.count; k++, i++) {
      if (stands && !round && k % 3 === 0) loose.push(i); const s = stands?.[k] ?? whole; if (s) { which[i] = id(s[0]); share[i] = s[1]; }
    }
  }
  g.userData = { all, which, share, loose, y: Float32Array.from({ length: n }, (_, k) => p.getY(k)), now: null }; return g;
}
const cast = (parts: Parts, what: Made) => { const m = made([parts[0]], what); m.geometry = laid(parts); return m; };
const lamps = (parts: Parts, colour: number) => { const m = lights([parts[0]], colour); m.geometry = laid(parts); return m; };
/** Puts everything on the land, and again only when the land has changed. */
function settle(o: THREE.Object3D, ground: Ground) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, l = g?.userData as { all?: Foot[]; which: Uint16Array; share: Float32Array; loose: number[]; y: Float32Array; now: number[] | null }; if (!g || !l?.all) return;
    const now = l.all.map((f) => f(ground)), { now: old } = l; if (old && now.every((v, i) => Math.abs(v - old[i]) < 0.005)) return; l.now = now;
    const p = g.attributes.position, q = g.attributes.normal as THREE.BufferAttribute | undefined;
    for (let i = 0; i < p.count; i++) p.setY(i, l.y[i] + now[l.which[i]] * l.share[i] || l.y[i]);
    if (q) for (const i of l.loose) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c).normalize(); for (let k = 0; k < 3; k++) q.setXYZ(i + k, b.x, b.y, b.z); }
    p.needsUpdate = true; if (q) q.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  });
}
const groundOf = (o: THREE.Object3D, [ax, az]: P2, land: Land): Ground => (x, z) => (land(o.position.x + x - ax, o.position.z + z - az) ?? o.position.y) - o.position.y;
/** The parts keep the park's own numbers, the landmark stands at its middle. */
const placed = (middle: P2, ...o: THREE.Object3D[]) => { const g = group(...o); g.position.set(-middle[0], 0, -middle[1]); return group(g); };
const moved = (p: P2[], [x, z]: P2): P2[] => p.map(([a, b]) => [a - x, b - z]);
/** Soft light on the ground below the lamps, no two of them quite as bright. */
function glow(spots: P2[], r: number, colour: number) {
  const k = document.createElement('canvas'); k.width = k.height = 128;
  const c = k.getContext('2d')!, f = c.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 16; i++) { const d = i / 16, v = Math.round((255 * (1 - d * d) ** 2) / (1 + 5 * d * d)); f.addColorStop(d, `rgb(${v},${v},${v})`); } c.fillStyle = f; c.fillRect(0, 0, 128, 128);
  const n = 3, side = Array.from({ length: n + 1 }, (_, i) => (i / n) * 2 - 1), all = spots.map(([x, z], i) => skin(side.map((a) => side.map((b): Corner => [x + a * r, 0.12, z + b * r, at(x + a * r, z + b * r)])), () => new THREE.Color().setScalar(0.72 + 0.28 * hash(i, 5)).getHex()));
  const o = new THREE.Mesh(laid(all), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(k), color: colour, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -40 })), p = o.geometry.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const [x, z] = spots[Math.floor(i / (n * n * 6))]; uv[i * 2] = (p.getX(i) - x) / r / 2 + 0.5; uv[i * 2 + 1] = (p.getZ(i) - z) / r / 2 + 0.5; }
  o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry.deleteAttribute('normal'); o.name = 'glow'; o.visible = false; return o;
}

// ---- What grows ----

/** Where each thing is in the picture of plants: a bush, a ball of petals, a star, long leaves, a cushion of small flowers, a plain corner for stakes and stems, and a patch of dug earth. */
const ART = { bush: [0, 0, 512, 512], ball: [512, 0, 256, 256], star: [768, 0, 256, 256], blades: [512, 256, 256, 256], cushion: [768, 256, 192, 192], plain: [984, 472, 16, 16], earth: [0, 512, 512, 512] };
let drawn: THREE.CanvasTexture | undefined;
function plants() {
  if (drawn) return drawn;
  const k = document.createElement('canvas'); k.width = k.height = 1024; const c = k.getContext('2d')!, tone = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;
  /** A pointed leaf that starts at x, y, with one half in the shade. */
  const leaf = (x: number, y: number, a: number, l: number, w: number, light: number, h = 96, s = 36) => {
    c.save(); c.translate(x, y); c.rotate(a);
    for (const e of sides) { c.fillStyle = tone(h, s, light + e * 4); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.38, e * w, l, 0); c.fill(); }
    c.strokeStyle = tone(h, s * 0.8, light + 11); c.lineWidth = Math.max(1, l / 60); c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.92, 0); c.stroke(); c.restore();
  };
  // The bush: stems first, then leaves from the dark inside to the light outside.
  c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.7; c.strokeStyle = tone(80, 26, 17 + i); c.lineWidth = 7; c.beginPath(); c.moveTo(256 + a * 26, 511); c.quadraticCurveTo(256 + a * 120, 380, 256 + a * 210, 190 + Math.abs(a) * 60); c.stroke(); }
  for (let i = 0; i < 210; i++) {
    const t = i / 210, a = hash(i, 1) * tau, r = Math.sqrt(hash(i, 2)) * (0.72 + 0.28 * t), v = Math.sin(a) * r, x = 256 + Math.cos(a) * r * 190 * (1 - 0.42 * Math.max(0, v)), y = 262 + v * 190;
    leaf(x, y, Math.atan2(v - 0.45, Math.cos(a) * r) + (hash(i, 3) - 0.5) * 1.7, 48 + 34 * hash(i, 4), 24 + 12 * hash(i, 5), 11 + 17 * t - 9 * v + 6 * hash(i, 6), 88 + 18 * hash(i, 7));
  }
  // Petals in rings, lighter towards the middle. The plant gives them their colour.
  for (let q = 0; q < 7; q++) { const R = 122 - q * 17, n = 17 - q * 2; for (let i = 0; i < n; i++) { c.save(); c.translate(640, 128); c.rotate(((i + (q % 2) / 2) / n) * tau); c.fillStyle = tone(0, 0, 78 + q * 3.2); c.strokeStyle = tone(0, 0, 38 + q * 5); c.lineWidth = 5; c.beginPath(); c.ellipse(R * 0.68, 0, R * 0.32, Math.min(26, R * 0.26), 0, 0, tau); c.fill(); c.stroke(); c.restore(); } }
  for (let q = 0; q < 3; q++) for (let i = 0; i < 15; i++) leaf(896, 128, ((i + q / 3) / 15) * tau, 122 - q * 30, 19, 80 + q * 7, 0, 0);
  c.fillStyle = tone(48, 85, 66); c.beginPath(); c.arc(896, 128, 19, 0, tau); c.fill();
  for (let i = 0; i < 17; i++) { const a = (hash(i, 8) - 0.5) * 2.3; leaf(640 + a * 16, 511, -pi / 2 + a, 170 + 75 * hash(i, 9) - 26 * Math.abs(a), 25, 17 + i * 1.5, 100, 30); }
  for (let i = 0; i < 70; i++) leaf(864 + (hash(i, 11) - 0.5) * 120, 446 - 100 * hash(i, 12), -pi / 2 + (hash(i, 13) - 0.5) * 2, 34, 11, 20 + i / 4, 92, 30);
  for (let i = 0; i < 95; i++) { const a = hash(i, 14) * pi, r = Math.sqrt(hash(i, 15)) * 82, x = 864 + Math.cos(a) * r, y = 424 - Math.sin(a) * r * 1.7; c.fillStyle = tone(0, 0, 80 + 18 * hash(i, 16)); for (let e = 0; e < 5; e++) { c.beginPath(); c.arc(x + Math.cos(e * 1.257 + i) * 4.6, y + Math.sin(e * 1.257 + i) * 4.6, 4, 0, tau); c.fill(); } }
  c.fillStyle = '#fff'; c.fillRect(968, 456, 48, 48);
  // Dug earth with a ragged edge: a dark ground, then crumbs with light on one side, and a little bark.
  const edge = (a: number) => 206 + 14 * Math.sin(a * 5 + 1) + 11 * Math.sin(a * 11) + 8 * Math.sin(a * 23 + 2);
  c.fillStyle = tone(26, 26, 14); c.beginPath(); for (let i = 0; i < 120; i++) { const a = (i / 120) * tau; c.lineTo(256 + Math.cos(a) * edge(a), 768 + Math.sin(a) * edge(a)); } c.fill();
  for (let i = 0; i < 1000; i++) {
    const a = hash(i, 21) * tau, r = Math.sqrt(hash(i, 22)) * (edge(a) + 16), x = 256 + Math.cos(a) * r, y = 768 + Math.sin(a) * r, s = 2 + 7 * hash(i, 23) ** 2, l = 10 + 15 * hash(i, 24), bark = hash(i, 25) < 0.16;
    c.fillStyle = tone(26, 28, l * 0.6); c.beginPath(); c.ellipse(x + 1.5, y + 2, s, s * 0.7, i, 0, tau); c.fill(); c.fillStyle = tone(bark ? 30 : 25, bark ? 34 : 24, l + (bark ? 13 : 3)); c.beginPath(); c.ellipse(x, y, bark ? s * 1.5 : s * 0.85, bark ? s * 0.4 : s * 0.6, i * 1.7, 0, tau); c.fill();
  }
  drawn = new THREE.CanvasTexture(k); drawn.colorSpace = THREE.SRGBColorSpace; drawn.anisotropy = 4; return drawn;
}
/** Plants as cards with that picture on them, all in one mesh. */
function sown() {
  const pos: number[] = [], uv: number[] = [], rgb: number[] = [], all: Foot[] = [], which: number[] = [], ids = new Map<Foot, number>(), col = new THREE.Color();
  /** The corners from the lower left around, and what each stands on. low: how much darker the lower two are. */
  const card = (art: keyof typeof ART, q: P3[], colour: number, foot: Foot | Foot[], light = 1, low = 1) => {
    const [x, y, w, h] = ART[art], m: P2[] = [[x + 1, y + h - 1], [x + w - 1, y + h - 1], [x + w - 1, y + 1], [x + 1, y + 1]]; col.set(colour);
    for (const i of [0, 1, 2, 0, 2, 3]) { const f = Array.isArray(foot) ? foot[i] : foot, k = i < 2 ? light * low : light; let id = ids.get(f); if (id === undefined) ids.set(f, (id = all.push(f) - 1)); pos.push(...q[i]); uv.push(m[i][0] / 1024, 1 - m[i][1] / 1024); rgb.push(col.r * k, col.g * k, col.b * k); which.push(id); }
  };
  /** One triangle of plain colour. */
  const point = (q: P3[], colour: number, foot: Foot) => { const [x, y, w, h] = ART.plain; col.set(colour); let id = ids.get(foot); if (id === undefined) ids.set(foot, (id = all.push(foot) - 1)); for (const c of q) { pos.push(...c); uv.push((x + w / 2) / 1024, 1 - (y + h / 2) / 1024); rgb.push(col.r, col.g, col.b); which.push(id); } };
  /** Stands upright and is seen from both sides. */
  const upright = (art: keyof typeof ART, x: number, y: number, z: number, w: number, h: number, turn: number, colour: number, foot: Foot, light = 1, low = 1) => { for (const e of sides) { const u = (Math.cos(turn) * e * w) / 2, v = (Math.sin(turn) * e * w) / 2; card(art, [[x - u, y, z - v], [x + u, y, z + v], [x + u, y + h, z + v], [x - u, y + h, z - v]], colour, foot, light, low); } };
  return {
    upright,
    /** A patch of earth that follows the land. */
    earth(x: number, y: number, z: number, w: number, turn: number, colour: number) { const q = [0, 1, 2, 3].map((i): P2 => [x + Math.cos(turn - (i * pi) / 2) * w * 0.707, z + Math.sin(turn - (i * pi) / 2) * w * 0.707]); card('earth', q.map(([a, b]): P3 => [a, y, b]), colour, q.map(([a, b]) => at(a, b))); },
    /** A blossom that looks towards a, and up by t. */
    bloom(art: 'ball' | 'star', x: number, y: number, z: number, r: number, a: number, t: number, colour: number, foot: Foot, both = false) {
      const ca = Math.cos(a), sa = Math.sin(a), u: P3 = [-ca * Math.sin(t) * r, Math.cos(t) * r, -sa * Math.sin(t) * r];
      for (const e of both ? sides : [1]) card(art, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): P3 => [x + sa * r * i * e + u[0] * j, y + u[1] * j, z - ca * r * i * e + u[2] * j]), colour, foot, 1.45);
    },
    /** The stalk of a flower, one narrow point from both sides. */
    stalk(x: number, y: number, z: number, h: number, a: number, colour: number, foot: Foot) { for (const e of sides) { const u = Math.cos(a) * e * 0.01, v = Math.sin(a) * e * 0.01; point([[x - u, y, z - v], [x + u, y, z + v], [x, y + h, z]], colour, foot); } },
    /** A round blossom: two upright cards across each other, darker below. */
    ball(x: number, y: number, z: number, r: number, a: number, colour: number, foot: Foot) { for (const t of [a, a + pi / 2]) upright('ball', x, y - r, z, r * 2, r * 2, t, colour, foot, 1.5, 0.62); },
    /** Three cards across each other. */
    bush(x: number, y: number, z: number, w: number, h: number, k: number, colour: number, foot: Foot) { for (let i = 0; i < 3; i++) upright('bush', x, y, z, w, h, k + (i * pi) / 3, colour, foot); },
    mesh() {
      const g = new THREE.BufferGeometry(), n = which.length; for (const [name, a, size] of [['position', pos, 3], ['normal', pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3], ['uv', uv, 2], ['color', rgb, 3]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
      g.userData = { all, which: Uint16Array.from(which), share: new Float32Array(n).fill(1), loose: [], y: Float32Array.from({ length: n }, (_, i) => pos[i * 3 + 1]), now: null };
      // SHEET: light goes by the normals, which all look up. So no card turns black because it faces away from the sun.
      const m = new THREE.MeshStandardMaterial({ map: plants(), alphaTest: 0.42, vertexColors: true, roughness: 0.85 }), o = new THREE.Mesh(g, m); m.defines = { ...m.defines, SHEET: '' }; o.castShadow = o.receiveShadow = true; return o;
    },
  };
}
type Sown = ReturnType<typeof sown>;

// ---- The reservoir ----

/** The edge of the water on the map, clockwise, with a joint in the concrete every three metres. */
const RIM = fine([[-129.66, 131.77], [-140.93, 110.84], [-150.18, 91.92], [-153, 80.25], [-153, 69.79], [-150.18, 59.73], [-148.17, 54.5], [-138.91, 41.62], [-129.66, 35.58], [-120.4, 32.36], [-114.77, 31.16], [-43.54, 23.11], [-33.07, 23.51], [-24.62, 25.93], [-15.37, 31.16],
  [-7.32, 40.01], [-3.7, 46.45], [-1.68, 56.91], [-2.49, 64.16], [-3.7, 70.19], [-7.72, 78.64], [-64.06, 142.23], [-69.69, 146.25], [-78.95, 150.68], [-85.79, 152.69], [-93.84, 152.69], [-107.52, 149.88], [-115.17, 146.25], [-123.62, 139.41]], 3.1, true);
const N = RIM.length, OUT = ways(RIM, true), MIDDLE: P2 = [-83, 82], HOUSE: P2 = [-89.6, 148.4];
/** At each joint: the land behind the edge, and the water at the foot of the lining. Close to the edge the map answers with either of them, so both are read a little way off, and neighbours are evened out. */
let known: { g: Ground; top: number[]; wet: number[] } | undefined;
const edges = (g: Ground) => {
  if (known?.g === g) return known;
  const wet = RIM.map(([x, z], i) => Math.max(-0.12, Math.min(...[2.8, 4.6, 6.4, 8.2].map((d) => g(x - OUT[i][0] * d, z - OUT[i][1] * d)))));
  const raw = RIM.map(([x, z], i) => { const read = (d: number) => g(x + OUT[i][0] * d, z + OUT[i][1] * d); for (const d of [1.1, 1.9, 2.8, 3.8, 5]) { const h = read(d); if (h > wet[i] + 0.3) return h - clamp((read(d + 1.8) - h) / 1.8, -0.05, 0.3) * (d - 1.1); } return wet[i] + 0.36; });
  return (known = { g, wet, top: raw.map((h, i) => Math.max(wet[i] + 0.36, raw[(i + N - 1) % N] * 0.25 + h * 0.5 + raw[(i + 1) % N] * 0.25)) });
};
const SHORE = RIM.map((_, i): Foot => (g) => edges(g).top[i]);
const slopes = new Map<string, Foot>();
/** A place on the sloping lining: s counts the joints along the rim, f goes from the water (0) to the top (1). */
function lining(s: number, f: number, up = 0): Corner {
  const i = Math.floor(s) % N, j = (i + 1) % N, t = s - Math.floor(s), mix = (a: number, b: number) => a + (b - a) * t, d = 0.14 + 2.1 * (1 - f) + up, key = `${i}/${t.toFixed(3)}/${f.toFixed(3)}`;
  let foot = slopes.get(key); if (!foot) slopes.set(key, (foot = (g) => { const { top, wet } = edges(g); return mix(top[i], top[j]) * f + mix(wet[i], wet[j]) * (1 - f); }));
  return [mix(RIM[i][0], RIM[j][0]) - mix(OUT[i][0], OUT[j][0]) * d, 0.12 * (1 - f) + 0.1 * f + up, mix(RIM[i][1], RIM[j][1]) - mix(OUT[i][1], OUT[j][1]) * d, foot];
}
/** Beside the gatehouse a parapet with diamonds stands in place of the fence, and behind it there is neither. The kerb is open in front of its door. */
const near = (i: number) => (RIM[i][1] > 140 ? Math.abs(RIM[i][0] - HOUSE[0]) : 99), walled = (i: number) => near(i) < 18, open = (i: number) => near(i) < 5.6, door = (i: number) => near(i) < 5.6 && near((i + 1) % N) < 5.6 && (RIM[i][0] - HOUSE[0]) * (RIM[(i + 1) % N][0] - HOUSE[0]) < 0;
/** How high the dark kerb is that carries the fence. */
const KERB = 0.5;
function basin(p: Parts, steel: Parts) {
  const rim = Array.from({ length: N + 1 }, (_, k) => k % N), edge = (i: number, d: number, y: number): Corner => [RIM[i][0] + OUT[i][0] * d, y, RIM[i][1] + OUT[i][1] * d, SHORE[i]], old: Quad[] = [], iron_: Quad[] = [];
  const kerb: P2[] = [[1.25, -0.6], [1.23, KERB], [0.82, KERB], [0.8, 0.27], [-0.16, 0.31], [-0.2, 0.05]], shades = [0x4b4841, 0x69645a, 0x524e46, 0x96917f, 0x6f6b61];
  for (let i = 0; i < N; i++) if (!door(i)) for (let k = 1; k < kerb.length; k++) { const j = (i + 1) % N, [a, y] = kerb[k - 1], [b, v] = kerb[k]; old.push([edge(i, a, y), edge(j, a, y), edge(j, b, v), edge(i, b, v), k === 2 ? [0x69645a, 0x625e54, 0x716c60][(i * 5) % 3] : k === 4 && i % 3 === 0 ? 0x8b8779 : shades[k - 1]]); }
  // The lining: old concrete, stained where it is always wet.
  const tones = [0x9a907c, 0x9f9581, 0x948b78, 0x9c917b, 0x978d7a];
  p.push(skin(rim.map((_, k) => { const [x, , z] = lining(k, 0), [u, v] = OUT[k % N]; return [lining(k, 1), lining(k, 0.55), lining(k, 0.2), lining(k, 0), [x - u, -0.25, z - v, lining(k, 0)[3]]] as Corner[]; }), (i, k) => (k > 2 ? 0x3c3a33 : k > 1 ? damp : tones[(i * 7 + k * 3) % 5])));
  // Every joint has opened, and from one to the next run the cracks for which this rim is known.
  const crack = (a: P2, b: P2, w: number) => { const l = Math.hypot((b[0] - a[0]) * 3, (b[1] - a[1]) * 2.6) || 1, u = ((b[1] - a[1]) * 2.6 * w) / l / 3, v = ((b[0] - a[0]) * 3 * w) / l / 2.6; old.push([lining(a[0] + u, a[1] - v, 0.014), lining(b[0] + u, b[1] - v, 0.014), lining(b[0], b[1] + v, 0.014), lining(a[0], a[1] + v, 0.014), 0x2b2924]); };
  for (let i = 0; i < N; i++) {
    if (open(i)) continue;
    const h = (k: number) => hash(i, k, 7), y = 0.32 + 0.5 * h(1), z = 0.32 + 0.5 * hash(i + 1, 1, 7), m = 0.3 + 0.55 * h(2);
    crack([i, 0.03], [i, 0.99], 0.075); if (h(3) < 0.2) continue;
    crack([i, y], [i + 0.34, m], 0.05); crack([i + 0.34, m], [i + 0.68, 0.3 + 0.55 * h(4)], 0.06); crack([i + 0.68, 0.3 + 0.55 * h(4)], [i + 0.999, z], 0.05);
    if (h(5) < 0.55) crack([i + 0.34, m], [i + 0.3 + 0.2 * h(6), h(7) < 0.5 ? 0.97 : 0.06], 0.045);
  }
  p.push(quads(old));
  // The black fence on the kerb: posts with an arm that leans out, rails, and three strands of wire. Wire mesh hangs between them.
  const net: Quad[] = [], along: number[] = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N; if (walled(i)) continue;
    stick(iron_, edge(i, 1.02, KERB - 0.1), edge(i, 1.02, 1.8), 0.042, iron); stick(iron_, edge(i, 1.02, 1.78), edge(i, 1.32, 2.12), 0.022, iron, 3); if (walled(j)) continue;
    stick(iron_, edge(i, 1.02, 1.74), edge(j, 1.02, 1.74), 0.026, iron, 3);
    for (const [d, y, r] of [[1.02, 1.12, 0.01], [1.02, KERB + 0.06, 0.013], [1.12, 1.88, 0.008], [1.22, 2, 0.008], [1.31, 2.11, 0.008]]) iron_.push([edge(i, d - r, y - r), edge(j, d - r, y - r), edge(j, d + r, y + r), edge(i, d + r, y + r), iron]);
    net.push([edge(i, 1.03, KERB + 0.04), edge(j, 1.03, KERB + 0.04), edge(j, 1.03, 1.74), edge(i, 1.03, 1.74), 0xffffff]); along.push(Math.round(Math.hypot(RIM[j][0] - RIM[i][0], RIM[j][1] - RIM[i][1]) / 0.42));
    // A sign with a few lines on it.
    if (i % 17 === 4) for (const [a, b, y, v, d, c] of [[0.36, 0.62, 1.12, 1.5, 1.07, 0xd9d8cf], [0.4, 0.58, 1.38, 1.43, 1.075, 0x3c5a78], [0.39, 0.59, 1.29, 1.32, 1.075, 0x55585a], [0.42, 0.56, 1.22, 1.25, 1.075, 0x55585a]]) { const q = (t: number, h: number): Corner => { const [x, , z, f] = edge(i, d, h), [u, , w] = edge(j, d, h); return [x + (u - x) * t, h, z + (w - z) * t, f]; }; iron_.push([q(a, y), q(b, y), q(b, v), q(a, v), c]); }
  }
  steel.push(quads(iron_));
  for (let i = 0; i < N; i++) if (walled(i) && !open(i)) {
    const j = (i + 1) % N, [x, , z] = edge(i, 0.55, 0), [u, , v] = edge(j, 0.55, 0), l = Math.hypot(u - x, v - z), turn = -Math.atan2(v - z, u - x), foot: Foot = SHORE[i];
    const put = (g: THREE.BufferGeometry, k = 0.5) => p.push(...on(foot, g.rotateY(turn).translate(x + (u - x) * k, 0.28, z + (v - z) * k)));
    put(block(0.62, 1.12, 0.5, 0, 0.5, 0, 0x7d786c), 0); put(block(0.74, 0.16, 0.62, 0, 1.12, 0, 0x8c8779), 0);
    if (!walled(j) || open(j)) continue; put(block(l, 0.9, 0.3, 0, 0.4, 0, 0x726e63)); put(block(l, 0.14, 0.48, 0, 0.92, 0, 0x868173));
    for (const s of sides) put(prism([[-0.85, 0], [0, -0.26], [0.85, 0], [0, 0.26]], 0, 0.05, 0x8a8577, [[-0.6, 0], [0, -0.17], [0.6, 0], [0, 0.17]]).rotateX(s * pi / 2).translate(0, 0.42, s * 0.15));
  }
  return chainlink(net, along);
}
/** Wire mesh of diamonds as wide as a hand. From afar it melts into a grey veil. along: how often the picture fits into each panel. */
function chainlink(net: Quad[], along: number[]) {
  const k = document.createElement('canvas'), n = 256, m = 6; k.width = k.height = n; const c = k.getContext('2d')!;
  for (const [colour, wide, off] of [['#0c0f10', 4.4, 0], ['#2c3233', 1.2, -1]] as const) for (let i = -m; i <= m * 2; i++) for (const s of sides) { c.strokeStyle = colour; c.lineWidth = wide; c.beginPath(); c.moveTo((i * n) / m + off - s * 4, -4); c.lineTo((i * n) / m + off + s * (n + 4), n + 4); c.stroke(); }
  const map = new THREE.CanvasTexture(k); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const g = laid([quads(net)]); g.setAttribute('uv', new THREE.Float32BufferAttribute(along.flatMap((a) => [0, 0, a, 0, a, 3, 0, 0, a, 3, 0, 3]), 2)); g.deleteAttribute('color');
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 })); o.receiveShadow = true; return o;
}
/** Two round ends and long sides, r metres deep on each side. */
const long = (r: number, half = 3.15, n = 9): P2[] => [...Array.from({ length: n + 1 }, (_, i): P2 => { const a = (i / n) * pi; return [half + Math.sin(a) * r, -Math.cos(a) * r]; }), ...Array.from({ length: n + 1 }, (_, i): P2 => { const a = pi + (i / n) * pi; return [-half + Math.sin(a) * r, -Math.cos(a) * r]; })];
const around = (r: number, s: number): [x: number, z: number, turn: number] => { const h = 3.15, l = 4 * h + tau * r; s = ((s % l) + l) % l; if (s < h) return [s, -r, 0]; s -= h; if (s < pi * r) { const a = s / r; return [h + Math.sin(a) * r, -Math.cos(a) * r, -a]; } s -= pi * r; if (s < 2 * h) return [h - s, r, pi]; s -= 2 * h; if (s < pi * r) { const a = pi + s / r; return [-h + Math.sin(a) * r, -Math.cos(a) * r, -a]; } return [-h + s - pi * r, -r, 0]; };
/** The gatehouse of 1901: a stained drum in the water and a little hall on it. */
function gatehouse(p: Parts, steel: Parts) {
  const own: Parts = [], R = 4.15, walls = 0xb0a897, light = 0xbfb8a7, shade = 0x8f887a, foot = at(HOUSE[0], HOUSE[1] + 6.4), ring = (r: number, y0: number, y1: number, c: number, r1 = r) => rounded(bare(prism(long(r, 3.15, 13), y0, y1, c, long(r1, 3.15, 13)), (_, y) => y < -0.9 && (y0 < 2.5 || y0 > 4.1)), 0, 0, 3.15);
  own.push(ring(R + 0.62, -6, -0.35, 0x625d51, R + 0.3), ring(R + 0.32, -0.95, -0.35, 0x4d493f), ring(R + 0.42, -0.35, 0.02, shade, R + 0.4), ring(R + 0.15, 0.02, 0.42, light), ring(R, 0.42, 2.72, walls), ring(R + 0.12, 2.72, 2.92, light), ring(R - 0.05, 2.92, 3.9, 0x6f695d), ring(R + 0.12, 3.9, 4.06, light), ring(R + 0.36, 4.06, 4.2, pale, R + 0.42), ring(R + 0.42, 4.2, 4.3, light), ring(R + 0.12, 4.3, 4.72, shade), ring(R + 0.2, 4.72, 4.82, light));
  const total = 4 * 3.15 + tau * R, put = (g: THREE.BufferGeometry, s: number) => { const [x, z, a] = around(R, s); own.push(g.rotateY(a).translate(x, 0, z)); };
  // Little pillars in fives, and a plain piece of wall after each five.
  for (let i = 0; i < 74; i++) put(bare(block(i % 6 < 5 ? 0.17 : 0.74, 1, i % 6 < 5 ? 0.16 : 0.1, 0, 3.41, -0.03, light), (x, y, z) => Math.abs(y) > 0.9 || behind(x, y, z)), ((i + 0.5) / 74) * total);
  const arch = new THREE.Shape([[-0.36, 0.95], [0.36, 0.95], [0.36, 1.95]].map(([x, y]) => new THREE.Vector2(x, y))); arch.absarc(0, 1.95, 0.36, 0, pi, false);
  const hood = new THREE.Shape(); hood.absarc(0, 1.95, 0.58, 0, pi, false); hood.absarc(0, 1.95, 0.4, pi, 0, true);
  for (let i = 0; i < 12; i++) { const s = ((i + 0.5) / 12) * total; if (i === 6 || i === 5) continue; put(bare(join([plate(arch, 0.06, -0.05, 0x2f302d, 5), plate(hood, 0.16, -0.12, light, 5), block(1.02, 0.12, 0.24, 0, 0.88, -0.08, light), block(0.05, 1.3, 0.08, 0, 1.55, -0.05, 0x8a8477)]), behind), s); }
  // The door looks away from the water: a stone frame, two leaves with sunken panels, hinges and a handle. A slab lies as a bridge from the path to the sill.
  const leaves: Parts = [block(1.5, 2.2, 0.06, 0, 1.13, 0, 0x23292a), block(1.86, 0.24, 0.34, 0, 2.33, -0.1, light), block(1.5, 0.09, 0.3, 0, 0.09, -0.1, shade)];
  for (const s of sides) {
    leaves.push(block(0.2, 2.2, 0.26, s * 0.8, 1.13, -0.08, light), block(0.66, 2.06, 0.06, s * 0.345, 1.16, -0.05, 0x33463e), block(0.11, 0.05, 0.05, s * 0.6, 0.5, -0.09, 0x1d2020), block(0.11, 0.05, 0.05, s * 0.6, 1.9, -0.09, 0x1d2020));
    for (const [y, h] of [[0.56, 0.62], [1.6, 0.98]]) { leaves.push(block(0.46, h, 0.012, s * 0.345, y, -0.083, 0x263530)); for (const e of sides) leaves.push(block(0.46, 0.03, 0.03, s * 0.345, y + (e * h) / 2, -0.09, 0x42574d), block(0.03, h, 0.03, s * 0.345 + e * 0.23, y, -0.09, 0x42574d)); }
  }
  leaves.push(block(0.05, 0.2, 0.03, 0.09, 1.08, -0.095, 0xa98d4d), block(0.04, 0.04, 0.08, 0.09, 1.1, -0.13, 0xc2a55e));
  put(bare(join(leaves), behind), total / 2); own.push(block(2.7, 0.6, 2.5, -0.22, -0.24, R + 1.15, 0x8b867a));
  for (const s of sides) own.push(block(0.34, 1.15, 1.5, -0.22 + s * 1.5, 0.02, 4.84, 0x6b665b), block(0.44, 0.1, 1.6, -0.22 + s * 1.5, 0.63, 4.84, 0x7a7568));
  own.push(block(0.7, 0.5, 0.7, 2.2, 5.02, 0.6, 0x55544e), dye(rod(0.2, 0.2, 0.7, -0.6, 4.7, 0, 8), 0x7b7a72));
  p.push(...on(foot, ...own.map((g) => g.translate(HOUSE[0], 0, HOUSE[1]))));
  // A mast with a red windsock.
  const sock = dye(new THREE.CylinderGeometry(0.07, 0.16, 0.85, 8, 1, true).rotateZ(-1.85).translate(0.5, 7.4, 0), 0xc9402a);
  steel.push(...on(foot, ...[line([0, 4.7, 0], [0, 7.6, 0], 0.035, 0x6d6a62), line([0, 7.52, 0], [0.09, 7.52, 0], 0.02, 0x6d6a62), block(0.3, 0.22, 0.2, 0, 6.3, 0, 0x8b8a84), sock].map((g) => g.translate(HOUSE[0] - 1.4, 0, HOUSE[1]))));
  // The rusty overflow with its tin hat, still dribbling, and a white gauge out in the water.
  const j = RIM.reduce((b, [x, z], i) => (Math.hypot(x + 72, z - 147) < Math.hypot(RIM[b][0] + 72, RIM[b][1] - 147) ? i : b), 0), x = RIM[j][0] - OUT[j][0] * 2, z = RIM[j][1] - OUT[j][1] * 2;
  steel.push(...on(SHORE[j], lathe([[0.42, -4.5], [0.42, 1.5], [0.46, 1.52], [0.46, 1.62], [0.42, 1.64], [0.6, 2.15]], rust, 14).translate(x, 0, z), lathe([[0.72, 2.12], [0.7, 2.2], [0.02, 2.52]], 0xa9aba8, 14).translate(x, 0, z)));
  for (const a of [0.4, 1.1, 2.6, 3.4]) for (let k = 0; k < 4; k++) { const q = (t: number): P3 => [x + Math.cos(a) * (0.42 + 0.75 * t), 0.75 - 1.5 * t * t, z + Math.sin(a) * (0.42 + 0.75 * t)]; steel.push(...on(SHORE[j], line(q(k / 4), q((k + 1) / 4), 0.014, 0xdfe6e6, 0.016, 3))); }
  steel.push(dye(rod(0.07, 0.07, 2.2, -103, -0.6, 139, 8), 0xe2e0d8), dye(rod(0.13, 0.01, 0.16, -103, 1.6, 139, 8), 0xe2e0d8));
  // The bare flagpole that everybody has in the picture, just left of the Space Needle.
  const [px, pz] = POLE; steel.push(...on(at(px, pz), dye(rod(0.42, 0.36, 0.5, px, -0.25, pz, 10), 0x8b867a), line([px, 0.2, pz], [px, 9, pz], 0.13, 0x9a6b43, 0.1, 8), line([px, 9, pz], [px, 25, pz], 0.1, 0xb9b3a8, 0.035, 8), oval(px, 25.1, pz, 0.17, 0.17, 0.17, 0x8a7a55)));
}
const POLE: P2 = [-150.6, 112.1];

// ---- Lamps, the overlook and the ponds ----

/** The globe lamps along the Concourse, on the path around the water, at the ponds and at the circle. */
const LAMPS: P2[] = [[-20.2, -158], [-8, -146.6], [-15.9, -131.2], [-3.4, -119.2], [-11.7, -104.8], [2.1, -92.6], [-7.2, -78.6], [8.2, -72.4], [1.4, -52.4], [18.4, -57.2], [12.2, -26.6], [28.6, -24.8], [24, -0.6], [40.4, 0.8], [39.6, 27.2], [52.2, 24.8], [49.4, 47], [64.4, 49.2], [63.6, 73.6], [76.2, 76.4],
  [-46, 19.6], [-79, 23.2], [-112, 27.1], [-142.6, 38.9], [-154.6, 60.5], [-156.6, 85.2], [-146.4, 108.5], [-131, 136.5], [-66.8, 148.6], [-48.2, 128.6], [-26.4, 104.2], [-5, 80.6], [1.4, 54.8], [-14.2, 27.8], [-15.2, -7.4], [3.9, -19.6], [29.9, 80], [47.6, 65.2], [15.6, 17.4], [26.8, 41]];
const BASKETS: P2[] = [[-28.6, -174.6], [-4.4, -174.4], [-30.4, -194.6], [-3, -194.6]];
function lampPost(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const o = [...[prism(rect(0.6, 0.6), -0.4, 0.24, bronze), prism(rect(0.5, 0.5), 0.24, 1.02, bronze, rect(0.3, 0.3)), prism(rect(0.4, 0.4), 1.02, 1.12, 0x665c4e)].map((g) => bare(g, under)), line([0, 1.1, 0], [0, 3.6, 0], 0.085, bronze, 0.058, 6), block(0.9, 0.035, 0.045, 0, 2.98, 0, bronze), dye(new THREE.CylinderGeometry(0.13, 0.07, 0.12, 7, 1, true).translate(0, 3.63, 0), bronze)];
  for (const s of sides) for (const e of sides) o.push(line([s * 0.24, 0.26, e * 0.24], [s * 0.15, 1.02, e * 0.15], 0.03, 0x665c4e, 0.03, 3));
  return [join(o), dye(new THREE.SphereGeometry(0.245, 8, 5).translate(0, 3.88, 0), 0xf4f1e6)];
}
/** The edge of the terrace in front of the Black Sun: two low walls that bend, a slab to sit on at the end of each, and the gap for the view. */
const SUN: P2 = [22.55, 27.9], AXIS: P2 = [-0.886, 0.463], ARC = 22, view = (a: number, r = ARC): P2 => { const u = Math.cos(a) * r - ARC + 4.8, v = Math.sin(a) * r; return [SUN[0] + AXIS[0] * u - AXIS[1] * v, SUN[1] + AXIS[1] * u + AXIS[0] * v]; };
const TERRACE: Foot = (g) => Math.max(...[-0.5, -0.3, -0.13, 0, 0.13, 0.3, 0.5].map((a) => g(...view(a, ARC - 1.2))));
function overlook(p: Parts, green: Sown) {
  for (const s of sides) {
    const wall = Array.from({ length: 9 }, (_, i) => view(s * (0.14 + (i / 8) * 0.4))), to = s > 0 ? wall : wall.reverse(), out = s > 0 ? -1 : 1, by = (a: number, d: number, g: THREE.BufferGeometry) => { const [x, z] = view(a, ARC + d); p.push(...on(TERRACE, g.rotateY(Math.atan2(AXIS[0], AXIS[1]) - a).translate(x, 0, z))); };
    p.push(swept(to, ([[0.2, -2], [0.2, 0.36], [0.27, 0.36], [0.27, 0.5], [-0.27, 0.5], [-0.27, 0.36], [-0.2, 0.36], [-0.2, -2]] as P2[]).map(([d, y]) => [d * out, y]), () => TERRACE, (i, k) => (k > 1 && k < 6 ? (i % 2 ? 0xa19c90 : 0xaaa598) : 0x8b867a)));
    // A block closes each end.
    for (const e of [0.14, 0.54]) by(s * e, 0, block(0.5, 2.5, 0.6, 0, -0.72, 0, 0x99948a));
    by(s * 0.215, -0.2, block(3.1, 1.6, 0.95, 0, -0.42, 0, 0x9d978a)); by(s * 0.215, -0.2, block(3.7, 0.26, 1.35, 0, 0.51, 0, 0x7e7f7e));
  }
  // Low shrubs grow on the slope below the wall, and leave the view free in the middle.
  for (let i = 0; i < 44; i++) { const e = i % 2 ? 1 : -1, [x, z] = view(e * (0.13 + 0.46 * hash(i, 1)), ARC + 1.5 + 2.6 * hash(i, 2)); green.bush(x, -0.08, z, 1.2 + 0.7 * hash(i, 3), 0.55 + 0.45 * hash(i, 4), i, [0x9fb08c, 0xb9c29a, 0x8f9f86, 0xc9b98a][i % 4], at(x, z)); }
}
/** The benches of the map and where they look, in degrees. Most of them have the water and the sunset before them. */
const BENCHES: [number, number, number][] = [[15.9, -8.5, 242], [18.1, -4.4, 242], [20.2, -0.5, 242], [22.4, 3.6, 242], [41.9, 42, 242], [43.8, 45.8, 242], [45.9, 49.5, 242], [48, 54, 242], [-13.4, 124.5, 316], [56.5, -77.1, 242], [-31.7, -171.6, 131]];
/** In front of the museum tubs with flowers and stone posts stand in turn across its axis. */
const FORECOURT = Array.from({ length: 9 }, (_, i): P2 => [67.6 + (i - 4) * 2.4 * 0.463, 3.1 + (i - 4) * 2.4 * 0.886]);
const BURKE: P2 = [18.8, 102.1], TOWER: P2 = [69.5, 131.2];
/** Turns a part that looks north and sets it down. */
const facing = (g: THREE.BufferGeometry, look: number, x: number, z: number) => g.rotateY((-look * pi) / 180).translate(x, 0, z);
function furniture(p: Parts, steel: Parts, green: Sown) {
  const wood = [0x8a6a48, 0x7f6040, 0x927250];
  const all: Parts = [0, 1, 2].map((i) => block(1.9, 0.045, 0.125, 0, 0.44, -0.17 + i * 0.15, wood[i]));
  for (const y of [0.62, 0.79]) all.push(dye(box(1.9, 0.125, 0.04), wood[y > 0.7 ? 1 : 0]).rotateX(0.2).translate(0, y, 0.2 + (y - 0.44) * 0.22));
  for (const s of sides) all.push(block(0.07, 0.78, 0.07, s * 0.9, 0.24, -0.17, iron), dye(box(0.07, 1.1, 0.08), iron).rotateX(0.16).translate(s * 0.9, 0.36, 0.2), block(0.07, 0.05, 0.44, s * 0.9, 0.64, 0, iron), block(0.07, 0.06, 0.4, s * 0.9, 0.39, 0, iron));
  const seat = bare(join(all), under); steel.push(...BENCHES.map(([x, z, look]) => on(at(x, z), facing(seat.clone(), look, x, z))[0]));
  for (const [i, [x, z]] of FORECOURT.entries()) {
    const f = at(x, z); if (i % 2 === 0) { p.push(...on(f, lathe([[0.27, -0.4], [0.27, 0.78], [0.3, 0.82], [0.3, 0.88], [0.22, 0.97], [0, 1.02]], 0x9b968c, 12).translate(x, 0, z))); continue; }
    p.push(...on(f, ...[prism(rect(2, 1.1), -0.4, 0.56, 0xa39d90, rect(2.1, 1.2)), prism(rect(2.16, 1.26), 0.56, 0.7, 0xaea89b), prism(rect(1.8, 0.9), 0.7, 0.705, 0x33291f)].map((g) => facing(g, 62.4 + 180, x, z))));
    for (let k = 0; k < 14; k++) { const a = ((k % 7) / 6 - 0.5) * 1.6, b = k < 7 ? -0.22 : 0.22, u = x - Math.cos(0.482) * b + Math.sin(0.482) * a, v = z + Math.sin(0.482) * b + Math.cos(0.482) * a; green.upright('blades', u, 0.66, v, 0.42, 0.34, k * 1.1, 0xe4ecc8, f); green.upright('cushion', u, 0.7, v, 0.46, 0.4, k * 1.3, [0x7a62c4, 0xf2cf46, 0x6a55b4][k % 3], f); }
  }
  // The column for a judge of the city, plain, without his portrait.
  p.push(...on(at(...BURKE), ...[prism(rect(3, 3), -0.6, 0.16, 0x8f8a80), prism(rect(2.3, 2.3), 0.16, 0.34, 0x9a958a), prism(rect(1.5, 1.5), 0.34, 1.3, 0xa7a196), prism(rect(1.66, 1.66), 1.3, 1.44, 0xb0aa9e, rect(1.3, 1.3)), rounded(lathe([[0.5, 1.44], [0.5, 1.54], [0.42, 1.62], [0.41, 2.6], [0.36, 4.7], [0.38, 4.78], [0.5, 4.86]], 0xa7a196, 20)), prism(rect(1.1, 1.1), 4.86, 5.04, 0xb0aa9e)].map((g) => facing(g, 242, ...BURKE))));
  // Clipped yews hide the foot of the water tower. The path to its door runs between them.
  for (let i = 0; i < 46; i++) { const e = i % 2 ? 1 : -1, t = Math.floor(i / 2) / 22, a = e * (0.17 + 1.12 * t), r = 16.6 + 1.9 * (i % 4 > 1 ? 1 : 0) + 0.4 * hash(i, 3), x = TOWER[0] + Math.sin(a) * r, z = TOWER[1] + Math.cos(a) * r; green.bush(x, -0.15, z, 2.7, 1.95 + 0.5 * hash(i, 4), i, [0x7d8d62, 0x6d7e58, 0x86946a][i % 3], at(x, z)); }
}
interface Pond { x: number; z: number; r: number }
const PONDS: Pond[] = [{ x: -4.5, z: -11.3, r: 6.84 }, { x: 36.35, z: 71, r: 6.8 }];
/** The land around a pond, read well outside, where the map has no water. */
const bank = ({ x, z, r }: Pond, g: Ground) => Array.from({ length: 12 }, (_, i) => g(x + Math.cos((i / 12) * tau) * (r + 2.9), z + Math.sin((i / 12) * tau) * (r + 2.9)));
/** The coping leans less than the hill, and the water lies level inside, high enough to cover the slope. */
const coping = (pond: Pond, a: number): Foot => (g) => { const all = bank(pond, g), k = (((a / tau) * 12) % 12 + 12) % 12, i = Math.floor(k), h = all[i] + (all[(i + 1) % 12] - all[i]) * (k - i); return h * 0.45 + Math.max(...all) * 0.55 - 0.02; };
const LEVEL = PONDS.map((pond): Foot => (g) => { const all = bank(pond, g); return Math.min(...all) * 0.41 + Math.max(...all) * 0.59 + 0.08; });
/** Where people sit on the coping: there nothing is planted. */
const PERCH = [0.6, 0.72, 2.5, 4.1];
function ponds(p: Parts, pads: Parts, green: Sown, still: Parts) {
  PONDS.forEach((pond, n) => {
    const { x, z, r } = pond, m = 72, ring = Array.from({ length: m }, (_, i): P2 => { const a = -(i / m) * tau; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }).reverse(), foots = ring.map(([u, v]) => coping(pond, Math.atan2(v - z, u - x)));
    p.push(rounded(swept(ring, [[1.14, -2.4], [1.14, 0.24], [1.06, 0.3], [-0.32, 0.3], [-0.4, 0.24], [-0.4, -2.4]], (i) => foots[i], (i, k) => (k === 2 ? [0xa39d8f, 0xaca697, 0x9b9587][i % 3] : k < 2 ? 0x9d978a : 0x6d6a5f), true), x, z));
    const inner = ring.map(([u, v]): Corner => [x + (u - x) * 0.955, 0, z + (v - z) * 0.955, LEVEL[n]]); still.push(skin([...inner, inner[0]].map((q) => [[x, 0, z, LEVEL[n]], q]), () => 0x24352f));
    // Rafts of pads, some of them red, with a flower here and there.
    const raft: Quad[] = [], bloom = join(Array.from({ length: 6 }, (_, k) => { const b = (k / 6) * tau; return dye(new THREE.ConeGeometry(0.045, 0.17, 3, 1, true).rotateZ(-0.62).rotateY(-b).translate(Math.cos(b) * 0.055, 0.08, Math.sin(b) * 0.055), n ? 0xf0e6ea : 0xe0a5bb); }));
    for (let i = 0; i < 90; i++) {
      const c = i % 5, a = c * 1.27 + n * 2 + 0.9 * (hash(i, 1, n) - 0.5), d = r * (0.38 + 0.12 * (c % 3)) + 2.2 * (hash(i, 2, n) - 0.5), u = x + Math.cos(a) * d, v = z + Math.sin(a) * d, w = 0.15 + 0.18 * hash(i, 3, n), t = hash(i, 4, n) * tau, y = 0.014 + 0.0004 * i, rim = (k: number): Corner => [u + Math.cos(t - k * 0.71) * w, y, v + Math.sin(t - k * 0.71) * w, LEVEL[n]];
      for (let k = 0; k < 8; k += 2) raft.push([[u, y, v, LEVEL[n]], rim(k), rim(k + 1), rim(k + 2), [0x4c6a35, 0x5a7a3e, 0x3f5c30, 0x6c7a3a, 0x7a4a35][Math.floor(hash(i, 5, n) * 5)]]);
      if (i % 8 === 4) pads.push(...on(LEVEL[n], bloom.clone().translate(u, y, v)));
    }
    pads.push(quads(raft));
    // On the lower side, where the wall is high, a border of lavender and low shrubs grows at its foot.
    for (let i = 0; i < 52; i++) {
      const a = pi + 0.35 - n * 0.2 + 3.1 * ((i + 0.5) / 52 - 0.5), d = r + 1.5 + 0.12 * hash(i, 6, n), u = x + Math.cos(a) * d, v = z + Math.sin(a) * d, f = at(u, v), h = 0.3 + 0.24 * hash(i, 7, n); if (PERCH.some((q) => Math.abs(q - a) < 0.11)) continue;
      green.earth(u, 0.035 + 0.003 * (i % 5), v, 1.15, i, 0xffffff); if (i % 3) green.upright('cushion', u, -0.02, v, 0.72, h, a + pi / 2, [0x8e7cc0, 0xa793cf, 0xcfc6dd, 0x8e7cc0][i % 4], f); green.bush(u, -0.04, v, 0.85, h + (i % 3 ? 0 : 0.2), i, [0xa7b590, 0xc3cba4, 0x93a486][i % 3], f);
    }
  });
}
function water(parts: Parts) {
  const g = laid(parts), n = g.attributes.position.count, tint = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
  for (let i = 0; i < n; i++) tint.setXYZW(i, 0.15, 0.21, 0.17, 0.2);
  g.setAttribute('tint', tint); g.setAttribute('grid', new THREE.BufferAttribute(new Float32Array(n * 2).fill(99), 2));
  // The same program as in the lock at Ballard, which also draws where there is no haze.
  const m = waterMaterial(), compile = m.onBeforeCompile; m.customProgramCacheKey = () => 'lock water';
  m.onBeforeCompile = (s, r) => { compile.call(m, s, r); s.fragmentShader = '#ifndef USE_FOG\nconst vec3 fogColor = vec3(.34, .43, .51);\n#endif\n' + s.fragmentShader; };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'pools'; return o;
}
const duck = () => join([oval(0, 0.07, 0, 0.1, 0.085, 0.19, 0x8c8275, 6), oval(0, 0.11, 0.17, 0.045, 0.04, 0.09, 0x2f2b28, 4), oval(0, 0.1, -0.13, 0.065, 0.075, 0.07, 0x5b3a28, 4), oval(0, 0.23, -0.17, 0.048, 0.055, 0.06, 0x24503d, 5), oval(0, 0.22, -0.245, 0.024, 0.012, 0.035, 0xc2a03c, 4)]);
/** Nine on the reservoir and two on each pond, each on its own round. */
function swim(o: THREE.Object3D, t: number) {
  const m = o.getObjectByName('ducks') as THREE.InstancedMesh, pools = o.getObjectByName('pools') as THREE.Mesh, now = pools.geometry.userData.now as number[] | null, bed = o.userData.bed as Ground | undefined;
  for (let i = 0; i < 13; i++) {
    const n = i - 9, pond = n < 0 ? null : PONDS[n >> 1], q = i * 0.31, speed = pond ? 0.05 : 0.018, a = t * speed + q + (n & 1) * 2.6, b = t * speed * 0.61 + q * 1.7, X = pond ? pond.r * 0.62 : 26, Z = pond ? pond.r * 0.5 : 17, x = (pond?.x ?? -38) + X * Math.sin(a) + (pond ? 0 : (i % 3) * 0.9), z = (pond?.z ?? 62) + Z * Math.sin(b) + (pond ? 0 : (i % 2) * 1.1);
    place(m.instanceMatrix.array as Float32Array, i, x, (pond ? now?.[n >> 1] ?? 0 : bed?.(x, z) ?? 0) + 0.012 * Math.sin(t * 1.7 + i), z, Math.atan2(X * speed * Math.cos(a), -Z * speed * 0.61 * Math.cos(b)), 0, 1.2);
  }
  m.instanceMatrix.needsUpdate = true;
}
function reservoir() {
  const p: Parts = [], steel: Parts = [], bulbs: Parts = [], still: Parts = [], green = sown();
  const fence = basin(p, steel); gatehouse(p, steel); overlook(p, green); ponds(p, steel, green, still); furniture(p, steel, green);
  // Reeds stand where the hill comes up through the water, on the upper side of each pond.
  PONDS.forEach(({ x, z, r }, n) => { for (let i = 0; i < 18; i++) { const a = (n ? 0.3 : -0.2) + 1.5 * (i / 17 - 0.5), d = r * (0.72 + 0.17 * hash(i, n, 3)), h = 0.75 + 0.5 * hash(i, n, 4); for (const k of [0.4, 1.9]) green.upright('blades', x + Math.cos(a) * d, -0.06, z + Math.sin(a) * d, 0.95, h, k + i, [0xffffff, 0xd8dcae, 0xc2d0a0][i % 3], LEVEL[n]); } });
  const mould = lampPost(); for (const [x, z] of [...LAMPS, ...BASKETS]) { const [post, globe] = on(at(x, z), ...mould.map((g) => g.clone().rotateY(hash(Math.round(x), Math.round(z)) * 0.5).translate(x, 0, z))); steel.push(post); bulbs.push(globe); }
  // The lamps of the stage light up a whole mesh. So whatever they do not reach is in these: the wings of the amphitheater, the chairs on its lawn, the asphalt around the statue, and the lamps themselves.
  wings(p, steel); camp(p, steel); bulbs.push(...strips()); p.push(asphalt());
  const birds = new THREE.InstancedMesh(duck(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 13); birds.name = 'ducks'; birds.frustumCulled = false; birds.castShadow = true;
  const o = placed(MIDDLE, cast(p, 'concrete'), cast(steel, 'paint'), fence, green.mesh(), water(still), lamps(bulbs, 0xfae6c2), glow([...LAMPS, ...BASKETS], 9.5, 0x5e4a2c), birds); swim(o, 0); return o;
}

// ---- The circle in front of the Conservatory ----

const CIRCLE: P2 = [-16.8, -184.2];
/** A smooth skin over rows of points. closed: each row runs around and meets itself. */
function hull(rows: P3[][], colour: number, closed = true) {
  const n = rows[0].length, idx: number[] = [], g = new THREE.BufferGeometry();
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < n - (closed ? 0 : 1); k++) { const a = (i - 1) * n + k, b = (i - 1) * n + ((k + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals(); return dye(g, colour);
}
/** A soft tube through points, as thick at each of them as r says. */
function tube(path: P3[], r: number[], colour: number, n = 9, steps = 3) {
  const c = new THREE.CatmullRomCurve3(path.map((q) => new THREE.Vector3(...q))), m = (path.length - 1) * steps, side = new THREE.Vector3(), up = new THREE.Vector3(), rows: P3[][] = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m, q = c.getPoint(t), d = c.getTangent(t), k = Math.min(Math.floor(i / steps), r.length - 2), w = r[k] + (r[k + 1] - r[k]) * (i / steps - k);
    if (!i) side.set(Math.abs(d.x) > 0.8 ? 0 : 1, 0, Math.abs(d.x) > 0.8 ? 1 : 0); side.addScaledVector(d, -side.dot(d)).normalize(); up.crossVectors(d, side);
    rows.push(Array.from({ length: n }, (_, j): P3 => { const a = (j / n) * tau, u = Math.cos(a) * w, v = Math.sin(a) * w; return [q.x + side.x * u + up.x * v, q.y + side.y * u + up.y * v, q.z + side.z * u + up.z * v]; }));
  }
  return hull(rows, colour);
}
/** The coat of the figure from the hem up: height, middle x and z, half width and depth, and how far it is open to his right and to his left. */
const COAT = [[0.86, 0.2, 0.05, 0.49, 0.4, 0.95, 0.14], [1.1, 0.19, 0.04, 0.42, 0.34, 0.8, 0.1], [1.35, 0.18, 0.03, 0.35, 0.29, 0.62, 0.08], [1.58, 0.17, 0.02, 0.31, 0.25, 0.48, 0.08], [1.85, 0.17, 0.01, 0.34, 0.25, 0.42, 0.22], [2.1, 0.17, 0, 0.385, 0.24, 0.42, 0.34], [2.28, 0.17, 0.02, 0.37, 0.2, 0.44, 0.44], [2.38, 0.17, 0.03, 0.26, 0.16, 0.5, 0.52], [2.45, 0.17, 0.04, 0.155, 0.14, 0.62, 0.62], [2.54, 0.17, 0.05, 0.13, 0.125, 0.72, 0.72]];
const cut = (y: number) => { const i = clamp(COAT.findIndex((q) => q[0] >= y), 1, COAT.length - 1), a = COAT[i - 1], b = COAT[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => v + (b[k] - v) * t); };
/** A point on the coat, off metres outside it. Angles run from the front over his right side. */
const cloth = (y: number, a: number, off = 0): P3 => { const [, x, z, w, d] = cut(y), low = clamp((1.7 - y) / 0.84, 0, 1), k = 1 + 0.05 * low * Math.sin(a * 7 + 1) + 0.03 * low * Math.sin(a * 12); return [x + (w * k + off) * Math.sin(a), y - 0.05 * low * low * Math.sin(a * 2 + 0.4), z - (d * k + off) * Math.cos(a)]; };
/** The statesman of 1909: open coat, a scroll in his left hand, one leg forward before a globe with a cloak thrown over it. The front looks towards -z, his right is +x. The head is nobody's likeness. */
function figure(): Parts {
  const c = 0x242c28, d = 0x1a201d, e = 0x2b342f, p: Parts = [], ball = (x: number, y: number, z: number, w: number, h: number, q: number, k = c, n?: number) => oval(x, y, z, w, h, q, k, n), level = Array.from({ length: 15 }, (_, i) => 0.86 + (i / 14) * 1.68);
  // Trousers, shoes, waistcoat with a wing collar and a bow.
  p.push(tube([[0.29, 1.32, 0.02], [0.3, 0.72, 0.03], [0.28, 0.34, 0.06], [0.27, 0.1, 0.03]], [0.17, 0.135, 0.11, 0.125], d), tube([[0.06, 1.34, 0], [-0.13, 0.8, -0.2], [-0.21, 0.4, -0.2], [-0.25, 0.1, -0.25]], [0.18, 0.15, 0.115, 0.125], d));
  for (const [x, z, a] of [[0.29, -0.04, -0.25], [-0.28, -0.34, 0.3]]) p.push(dye(new THREE.SphereGeometry(1, 10, 7).scale(0.082, 0.07, 0.175).rotateY(a).translate(x, 0.06, z), d));
  p.push(hull([[1.2, 0.86], [1.4, 0.9], [1.41, 0.97], [1.6, 0.95], [1.85, 0.93], [2.1, 0.9], [2.28, 0.8], [2.4, 0.62], [2.5, 0.8]].map(([y, k]) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * tau, [, x, z, w, q] = cut(y); return [x + w * k * Math.sin(a), y, z - q * k * Math.cos(a)] as P3; })), d));
  for (let i = 0; i < 5; i++) p.push(ball(0.15 - i * 0.006, 1.5 + i * 0.12, cut(1.5 + i * 0.12)[2] - cut(1.5 + i * 0.12)[4] * 0.97, 0.016, 0.016, 0.012, e, 5));
  for (const s of sides) p.push(ball(0.14 + s * 0.065, 2.45, -0.135, 0.065, 0.035, 0.03, e, 6));
  // The coat: one skin around him with folds, a turned hem and turned edges, then collar and lapels.
  p.push(hull([level[0] + 0.03, ...level].map((y, i) => { const [, , , , , a, b] = cut(y), n = 25, off = i ? 0 : -0.05; return [cloth(y, a, -0.05), ...Array.from({ length: n }, (_, k) => cloth(y, a + ((tau - a - b) * k) / (n - 1), off)), cloth(y, -b, -0.05)]; }), c, false));
  for (const s of sides) p.push(hull(Array.from({ length: 9 }, (_, i) => { const y = 1.62 + i * 0.105, [, , , , , a, b] = cut(Math.min(y, 2.5)), from = s > 0 ? a : -b, w = (0.06 + 0.5 * Math.min(1, i / 6)) * (i === 7 ? 0.7 : 1) * s; return [cloth(y, from - 0.05 * s, 0.004), cloth(y, from + w * 0.15, 0.032), cloth(y, from + w * 0.8, 0.036), cloth(y, from + w, 0.006)]; }), e, false));
  // Sleeves with cuffs, hands, and the scroll that unrolls down his left side.
  p.push(tube([[0.32, 2.3, 0.03], [0.5, 2.2, 0.04], [0.61, 1.88, 0.07], [0.66, 1.56, 0.01], [0.67, 1.33, -0.06]], [0.04, 0.112, 0.108, 0.09, 0.105], c, 11), tube([[0.67, 1.36, -0.05], [0.68, 1.24, -0.09], [0.66, 1.08, -0.1]], [0.055, 0.07, 0.03], e, 7), tube([[0.67, 1.3, -0.08], [0.64, 1.2, -0.15], [0.64, 1.14, -0.16]], [0.025, 0.024, 0.012], e, 5));
  p.push(tube([[0.02, 2.3, 0.03], [-0.16, 2.2, 0.04], [-0.3, 1.92, 0.06], [-0.31, 1.76, -0.1], [-0.24, 1.8, -0.29]], [0.04, 0.112, 0.108, 0.1, 0.096], c, 11), tube([[-0.27, 1.8, -0.27], [-0.2, 1.82, -0.37], [-0.12, 1.8, -0.42]], [0.055, 0.07, 0.035], e, 7));
  for (let i = 0; i < 3; i++) p.push(tube([[-0.15, 1.85 - i * 0.045, -0.37], [-0.08, 1.85 - i * 0.045, -0.41], [-0.07, 1.84 - i * 0.045, -0.35]], [0.026, 0.024, 0.014], e, 5, 2));
  p.push(tube([[-0.22, 1.98, -0.32], [-0.1, 1.94, -0.4], [0.02, 1.9, -0.42]], [0.05, 0.05, 0.05], e, 8, 2), ...[0, 0.035].map((o) => hull(Array.from({ length: 9 }, (_, i) => Array.from({ length: 6 }, (_, k): P3 => { const t = i / 8, u = k / 5; return [-0.21 + u * 0.22 - 0.05 * t + o, 1.94 - t * (0.62 + 0.1 * u), -0.33 - 0.06 * u - 0.05 * Math.sin(t * 3 + u * 2) - o]; })), o ? d : e, false)));
  // The head: a ball with brow, nose, lips and chin, and hair that is combed back.
  const head = new THREE.SphereGeometry(1, 24, 16), q = head.attributes.position, bump = (x: number, y: number, w: number, h: number) => Math.exp(-(((x / w) ** 2) + ((y / h) ** 2)));
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), y = q.getY(i), z = q.getZ(i), f = clamp(-z * 2.2, 0, 1), hair = clamp((Math.max(z + 0.42, (y - 0.5) * 2.4)) * 3, 0, 1) * clamp((y + 0.62) * 3, 0, 1);
    const k = 1 + f * (0.3 * bump(x, y + 0.13, 0.13, 0.12) + 0.17 * bump(x, y - 0.06, 0.09, 0.18) + 0.1 * bump(Math.abs(x) - 0.27, y - 0.2, 0.2, 0.07) - 0.16 * bump(Math.abs(x) - 0.31, y - 0.05, 0.14, 0.09) + 0.07 * bump(x, y + 0.4, 0.2, 0.05) - 0.06 * bump(x, y + 0.47, 0.24, 0.03) + 0.06 * bump(x, y + 0.54, 0.18, 0.05) + 0.15 * bump(x, y + 0.76, 0.3, 0.16) + 0.07 * bump(Math.abs(x) - 0.48, y + 0.16, 0.16, 0.14)) + hair * (0.17 + 0.07 * Math.sin(x * 9 + y * 13 + z * 7) + 0.04 * Math.sin(z * 21 + y * 5));
    q.setXYZ(i, x * 0.13 * k * (y < 0 ? 1 + y * 0.12 : 1), y * 0.2 * k, z * 0.158 * k);
  }
  // Eyes and mouth lie in shadow.
  head.computeVertexNormals(); const face = [dye(head, c), ...sides.flatMap((s) => [ball(s * 0.044, 0.01, -0.136, 0.022, 0.009, 0.01, 0x121614, 6), ball(s * 0.136, -0.02, 0.02, 0.018, 0.045, 0.03, c, 6)]), ball(0, -0.092, -0.149, 0.032, 0.005, 0.01, 0x121614, 6)];
  p.push(...face.map((g) => g.rotateY(0.42).translate(0.13, 2.71, -0.03)), tube([[0.17, 2.36, 0.03], [0.15, 2.5, 0], [0.14, 2.62, 0]], [0.1, 0.09, 0.09], c, 9, 2));
  // The globe in its stand, half hidden by the cloak, and books and rolls on the floor.
  const [gx, gy, gz] = [-0.33, 0.78, 0.2], foot = (a: number, r: number, y: number): P3 => [gx + Math.cos(a) * r, y, gz + Math.sin(a) * r];
  p.push(ball(gx, gy, gz, 0.27, 0.27, 0.27, d, 16), dye(new THREE.TorusGeometry(0.31, 0.022, 4, 20).rotateX(pi / 2 - 0.12).translate(gx, gy, gz), e), dye(new THREE.TorusGeometry(0.295, 0.013, 3, 20).rotateY(0.7).translate(gx, gy, gz), e));
  for (let i = 0; i < 4; i++) { const a = 0.5 + (i * pi) / 2; p.push(tube([foot(a, 0.31, gy), foot(a, 0.3, 0.5), foot(a, 0.17, 0.25), foot(a, 0.27, 0.02)], [0.03, 0.035, 0.026, 0.04], e, 6, 2)); }
  p.push(hull(Array.from({ length: 7 }, (_, i) => Array.from({ length: 20 }, (_, k): P3 => { const a = (k / 20) * tau, t = (i / 6) * (1.62 + 0.34 * Math.sin(a * 3 + 0.6) + 0.22 * Math.sin(a * 5)), r = 0.31 + 0.02 * Math.sin(a * 8) * t; return [gx + 0.04 + Math.cos(a) * r * Math.sin(t), gy + 0.03 + r * Math.cos(t), gz + Math.sin(a) * r * Math.sin(t)]; })), c));
  p.push(tube([[-0.14, 1.14, 0.12], [-0.2, 1.12, 0.1], [-0.3, 1.09, 0.14]], [0.14, 0.1, 0.05], c, 8), ...[[0.44, 0.06, 0.3, 0.3, 0.12, 0.22, 0.4], [0.42, 0.155, 0.31, 0.26, 0.07, 0.2, 0.1], [0.4, 0.22, 0.3, 0.24, 0.06, 0.18, 0.8]].map(([x, y, z, w, h, l, a]) => dye(box(w, h, l), d).rotateY(a).translate(x, y, z)), tube([[0.56, 0.05, 0.1], [0.38, 0.06, 0.02]], [0.045, 0.045], e, 7, 1), tube([[-0.5, 0.045, -0.12], [-0.4, 0.05, -0.32]], [0.04, 0.04], e, 7, 1));
  return p;
}
/** One laurel leaf that lies on a round wall of radius r, at the angle a from the front, tipped by turn. */
const leaf = (a: number, y: number, r: number, turn: number, l: number, colour: number) => { const [A, B, C, D, M] = [[-l / 2, 0, 0], [0, l * 0.24, 0], [l / 2, 0, 0], [0, -l * 0.24, 0], [0, 0, -l * 0.17]], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([A, M, B, B, M, C, C, M, D, D, M, A].flat(), 3)); g.computeVertexNormals(); return dye(g, colour).rotateZ(turn).translate(0, y, -r).rotateY(a); };
const asphalt = () => skin(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * tau; return [2.7, 4.4, 6.15].map((r): Corner => { const x = CIRCLE[0] + Math.cos(a) * r, z = CIRCLE[1] + Math.sin(a) * r; return [x, 0.075, z, at(x, z)]; }); }), () => 0x57554f);
function circle() {
  const p: Parts = [], metal: Parts = [], green = sown(), g = at(...CIRCLE), granite = 0x9a948b, [X, Z] = CIRCLE, set = (o: THREE.BufferGeometry) => o.rotateY(pi).translate(X, 0, Z), dark = 0x2f3a34, soft = 0x3b4740;
  // A low ring, then a round step that sweeps up to the drum of grey granite.
  const solid: Parts = [lathe([[2.72, -0.6], [2.72, 0.2], [2.52, 0.22], [2.5, 0.14], [1.7, 0.14]], 0xa8a297, 40), rounded(lathe([[1.82, -0.3], [1.82, 0.5], [1.79, 0.54]], granite, 48)), lathe([[1.79, 0.54], [1.62, 0.6], [1.44, 0.69], [1.3, 0.8], [1.2, 0.93], [1.17, 1.02]], 0xa9a39a, 48),
    lathe([[1.12, 1], [1.12, 1.13], [1.09, 1.15], [1.09, 1.37], [1.05, 1.44], [0.99, 1.48], [0.935, 1.62]], granite, 40), rounded(lathe([[0.935, 1.62], [0.87, 3.46]], 0x958f86, 72)), lathe([[0.87, 3.46], [0.91, 3.48], [0.91, 3.53], [0.86, 3.6], [0.86, 3.76], [0.95, 3.86], [0.95, 3.93], [0.82, 4.02]], 0x9a948b, 40)];
  for (let i = 0; i < 8; i++) solid.push(block(0.014, 0.6, 0.01, 0, 0.22, -1.82, 0x6f6a62).rotateY((i * pi) / 4 + pi / 8));
  p.push(...on(g, ...solid.map(set)));
  // Bronze: a thick wreath of laurel at the foot, a frieze with a band of letters, and garlands that hang from eight roses with ribbons.
  const trim: Parts = [new THREE.TorusGeometry(1.1, 0.105, 5, 34).rotateX(pi / 2).translate(0, 1.26, 0), new THREE.CylinderGeometry(0.868, 0.868, 0.155, 36, 1, true).translate(0, 3.68, 0)].map((o) => dye(o, dark));
  for (let i = 0; i < 34; i++) for (const k of [-1, 0, 1]) trim.push(leaf(((i + (k ? 0.5 : 0)) / 34) * tau, 1.26 + k * 0.066, 1.205 - 0.035 * Math.abs(k), k * 0.35, 0.24, k ? soft : 0x46534a));
  for (let i = 0; i < 26; i++) { const a = 0.62 + ((i + 0.5) / 26) * (tau - 1.24); for (const k of sides) trim.push(leaf(a, 3.68 + k * 0.035, 0.876, (a < pi ? k : -k) * 0.55, 0.17, soft)); }
  trim.push(dye(new THREE.CylinderGeometry(0.885, 0.885, 0.15, 12, 1, true, -0.55, 1.1).rotateY(pi).translate(0, 3.68, 0), 0x3f5249));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau, way = (t: number): P3 => { const b = a + (t * tau) / 16, y = 3.36 - 0.17 * (1 - t * t); return [-Math.sin(b) * 0.915, y, -Math.cos(b) * 0.915]; };
    trim.push(tube([-0.9, -0.45, 0, 0.45, 0.9].map(way), [0.026, 0.05, 0.062, 0.05, 0.026], dark, 5, 1));
    for (let k = 0; k < 11; k++) { const t = -0.85 + k * 0.17, [, y] = way(t); for (const s of [-1, 0, 1]) trim.push(leaf(a + (t * tau) / 16, y + s * 0.036, 0.945 + (s ? 0.012 : 0.04) - 0.04 * t * t, (t > 0 ? 1 : -1) * 0.3 * Math.abs(t) + s * 0.5, 0.115, s ? soft : 0x46534a)); }
    const b = a + tau / 16; trim.push(dye(new THREE.CylinderGeometry(0.062, 0.075, 0.05, 9).rotateX(pi / 2).translate(0, 3.38, -0.9).rotateY(b), soft), oval(0, 3.38, -0.93, 0.03, 0.03, 0.02, 0x4a584e, 6).rotateY(b)); for (const s of sides) trim.push(dye(box(0.045, 0.24, 0.03), soft).rotateZ(s * 0.13).translate(s * 0.04, 3.22, -0.895).rotateY(b));
  }
  // The plate on the front, with a small cornice and rows of raised letters, too small to read.
  const patch_ = (r: number, y: number, h: number, wide: number, colour: number, from = 0, n = 10) => dye(new THREE.CylinderGeometry(r, r + 0.02 * h, h, n, 1, true, from - wide / 2, wide).rotateY(pi).translate(0, y, 0), colour);
  trim.push(patch_(0.945, 2.36, 1.32, 0.98, 0x35493f), patch_(0.97, 3.05, 0.08, 1.08, 0x3f5449), patch_(0.955, 1.71, 0.05, 1.02, 0x3f5449));
  for (let i = 0; i < 9; i++) { const y = 2.88 - i * 0.125, wide = i ? 0.6 + 0.2 * hash(i, 4) : 0.74; for (let t = -wide / 2, k = 0; t < wide / 2 - 0.04; k++) { const w = Math.min(0.05 + 0.13 * hash(i, k, 6), wide / 2 - t); trim.push(patch_(0.951 + 0.02 * (3.02 - y), y, i ? 0.042 : 0.062, w, 0x7d8c78, t + w / 2, 2)); t += w + 0.028; } }
  metal.push(...on(g, ...[...trim, lathe([[0.83, 4], [0.83, 4.13], [0.81, 4.16], [0.01, 4.17]], 0x2f3a33, 36), ...figure().map((o) => o.translate(0, 4.16, 0))].map(set)));
  // The flower beds under the glass on both sides of the door: white along the lawn, then colours, then tall leaves.
  for (const s of sides) {
    const inner = -17.6 + s * 3.6, outer = -17.6 + s * 20.5, edge = (t: number) => -204.4 + 1.5 * Math.sin(t * pi) - 1.3 * t, X_ = (t: number) => inner + (outer - inner) * t;
    p.push(skin(Array.from({ length: 11 }, (_, i) => [-208.6, -206.4, edge(i / 10)].map((z): Corner => [X_(i / 10), 0.1, z, at(X_(i / 10), z)])), () => 0x3f3128));
    for (let i = 0; i < 46; i++) { const t = (i + 0.5) / 46, x = X_(t), z = edge(t) - 0.22 + 0.12 * hash(i, 6), f = at(x, z); for (const a of [0.3, 1.9]) green.upright('cushion', x, 0.04, z, 0.52, 0.3, a + i, 0xffffff, f); }
    for (let i = 0; i < 64; i++) {
      const t = 0.02 + 0.96 * hash(i, 21, s), q = hash(i, 22, s), x = X_(t), z = edge(t) - 0.7 - q * 2, f = at(x, z), h = 0.38 + 0.3 * q, c = [0xd8437a, 0x8a55c0, 0xe2526a, 0xd58fd0, 0xf0a04a][Math.floor(q * 4.99)];
      green.bush(x, 0, z, 0.72, h, i, [0xffffff, 0xd9e4c0, 0xe0a8a8][i % 3], f); for (let k = 0; k < 5; k++) { const a = k * 2.4 + i, d = 0.1 + 0.22 * hash(i, k); green.bloom('star', x + Math.cos(a) * d, h * (0.8 + 0.3 * hash(k, i)), z + Math.sin(a) * d, 0.06 + 0.03 * hash(k, i, 2), k % 3 ? a : pi / 2, 0.7, c, f); }
    }
    for (let i = 0; i < 9; i++) { const x = X_((i + 0.5) / 9), z = -208 + 0.4 * hash(i, 5), f = at(x, z), h = 1 + 0.5 * hash(i, 6); if (i % 3 === 1) green.bush(x, 0, z, 1.5, h * 1.25, i, i % 2 ? 0xe0a29c : 0xd0b4bc, f); else for (let k = 0; k < 3; k++) green.upright('blades', x, 0, z, h * 1.15, h, i + (k * pi) / 3, 0xffffff, f); }
  }
  // Big baskets of petunias hang around the lamps here.
  for (const [x, z] of BASKETS) {
    const f = at(x, z); for (let i = 0; i < 9; i++) { const k = Math.floor(i / 3); green.upright('cushion', x, [1.28, 1.6, 1.98][k], z, [0.72, 1.06, 0.94][k], 0.66, (i * pi) / 3 + k * 0.5, [0x4c6634, 0x5b7540, 0x68824a][k], f); }
    for (let i = 0; i < 48; i++) { const a = i * 2.4, y = i / 48, w = 0.47 * Math.sin(pi * (0.12 + 0.76 * y)) + 0.02; green.bloom('star', x + Math.cos(a) * w, 1.36 + 1.16 * y, z + Math.sin(a) * w, 0.032 + 0.014 * hash(i, 3), a, 0.25, [0x8d5ad0, 0x6f44b8, 0xb064c8][i % 3], f); }
  }
  const o = placed(CIRCLE, cast(p, 'stone'), cast(metal, 'copper'), green.mesh()); const turned = group(o); o.rotation.y = pi; return turned;
}

// ---- The amphitheater ----

const STAGE: P2 = [-118.5, -18], LOOK = 68.5, cs = Math.cos((LOOK * pi) / 180), sn = Math.sin((LOOK * pi) / 180), onStage = (x: number, z: number): P2 => [STAGE[0] + x * cs - z * sn, STAGE[1] + x * sn + z * cs];
/** The roof is one great leaf: a rib along the middle that climbs to the lawn, and two halves that hang from it and lift again at the front. */
const leafWide = (v: number) => 6.6 + 3.2 * Math.sin(pi * (0.1 + 0.66 * v)), leafAt = (u: number, v: number): P3 => { const w = leafWide(v), a = Math.abs(u); return [u * w, 4.35 + 2.75 * v ** 1.25 - (1.15 - 0.55 * v) * a ** 1.7 + 0.35 * v * v * a * a, 5.4 - 14.6 * v + 2.9 * v * v * a ** 1.6]; };
/** The stage lies as high as the lawn in front of it. */
const BOARDS: Foot = (g) => Math.max(...[-6, 0, 6].map((x) => g(...onStage(x, -7.5))));
/** The doors of the restrooms, and what their wing stands on: its floor lies level with the land in front of the highest one. */
const DOORS = [5.4, 7.2, 9], SILL: Foot = (g) => Math.max(...DOORS.map((x) => g(...onStage(x, 14)))) - 0.46;
function amphitheater() {
  const steel: Parts = [], bright: Parts = [], base: Parts = [], dark = 0x3a3733, copper = 0x9a5f3d, board = 0xe9dfca;
  base.push(prism([[-7.6, 6.4], [-7.6, -5.2], ...Array.from({ length: 11 }, (_, i): P2 => { const u = -1 + i / 5; return [u * 7.6, -5.2 - 1.9 * (1 - u * u)]; }), [7.6, 6.4]] as P2[], -2.6, 0.42, 0x8f8a80), prism([[-7.35, 6.2], [-7.35, -5.1], ...Array.from({ length: 11 }, (_, i): P2 => { const u = -1 + i / 5; return [u * 7.35, -5 - 1.85 * (1 - u * u)]; }), [7.35, 6.2]] as P2[], 0.42, 0.45, 0x4b4a4a));
  for (let i = 0; i < 2; i++) base.push(prism([...Array.from({ length: 11 }, (_, k): P2 => { const u = -0.5 + k / 10; return [u * 7.6, -5.2 - 1.9 * (1 - u * u) - 0.36 * (2 - i)]; }), [3.8, -5], [-3.8, -5]], -2.4, 0.14 + 0.14 * i, 0x9d978b));
  // The leaf: seams of metal above, boards between the veins below, and a dark edge all around.
  const U = 14, V = 12, us = Array.from({ length: U + 1 }, (_, i) => -1 + (2 * i) / U), vs = Array.from({ length: V + 1 }, (_, i) => i / V), corner = (u: number, v: number, d: number): Corner => { const [x, y, z] = leafAt(u, v); return [x, y + d, z]; };
  steel.push(skin(us.map((u) => vs.map((v) => corner(u, v, 0.3))), (i) => (i % 2 ? 0x6f7371 : 0x7a7e7b)), skin([...us.map((u) => [u, 1]), ...vs.slice(0, -1).reverse().map((v) => [1, v]), ...us.slice(0, -1).reverse().map((u) => [u, 0]), ...vs.slice(1).map((v) => [-1, v])].map(([u, v]) => [corner(u, v, 0.34), corner(u, v, -0.04)]), () => dark));
  bright.push(skin(us.map((u) => vs.map((v) => corner(u, v, 0))), (i, k) => [board, 0xe2d6bd, 0xefe6d3][(i * 3 + k * 5) % 3]));
  const under = (a: P2, b: P2, r: number, c: number, n = 5) => { for (let i = 0; i < n; i++) { const q = (t: number) => { const [x, y, z] = leafAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); return [x, y - 0.07, z] as P3; }; steel.push(line(q(i / n), q((i + 1) / n), r, c)); } };
  under([0, 0], [0, 1], 0.17, dark, 10); for (const s of sides) for (const v of [0.04, 0.2, 0.36, 0.52, 0.68]) under([0, v], [s, Math.min(1, v + 0.27)], 0.075, 0x6b5a45, 6);
  // Slim steel trees carry it.
  const top = (u: number, v: number): P3 => { const [x, y, z] = leafAt(u, v); return [x, y - 0.1, z]; };
  for (const s of sides) { for (const [u, v] of [[0.35, 0.72], [0.8, 0.74], [0.72, 0.42]]) steel.push(line([s * 6.4, 0.4, -2.6], top(s * u, v), 0.13, dark, 0.075, 7)); for (const [u, v] of [[0.3, 0.12], [0.85, 0.2], [0.8, 0.03]]) steel.push(line([s * 6.4, 0.4, 4.7], top(s * u, v), 0.12, dark, 0.07, 7)); steel.push(dye(rod(0.26, 0.26, 0.1, s * 6.4, 0.42, -2.6, 10), dark)); }
  // Tall panels at the back turn on pivots; when nobody plays they stand open to the trees.
  for (const [i, x] of row(8, 11.4).entries()) { const a = 0.95 - 0.09 * Math.abs(i - 3.5), h = leafAt(x / 7.4, 0.08)[1] - 0.75; steel.push(block(1.52, h, 0.09, 0, h / 2 + 0.55, 0, i % 2 ? copper : 0xa46a45).rotateY(a).translate(x, 0, 5), line([x, 0.42, 5], [x, h + 1, 5], 0.035, dark)); for (const y of [0.3, 0.6]) steel.push(block(1.56, 0.05, 0.12, 0, 0.55 + h * y, 0, 0x7c4a30).rotateY(a).translate(x, 0, 5)); }
  // What the band has brought: two speakers, a stool, a mat, and the lamps under the ribs.
  for (const s of sides) steel.push(block(0.55, 1.15, 0.5, s * 5.2, 1.02, -4.3, 0x1d1d1e), dye(rod(0.2, 0.2, 0.03, 0, 0, 0, 10).rotateX(pi / 2).translate(s * 5.2, 1.2, -4.56), 0x37383a), block(0.4, 0.3, 0.42, s * 2.1, 0.6, -5.2, 0x1d1d1e)); steel.push(block(0.42, 0.45, 0.42, 0.95, 0.67, -2.7, 0x6d4a32), block(3.6, 0.02, 2.4, 0, 0.46, -3, 0x6a2f2c));
  const roof = cast(on(BOARDS, ...bright), 'paint'); roof.name = 'soffit';
  return group(cast(on(BOARDS, ...base), 'concrete'), cast(on(BOARDS, ...steel), 'paint'), roof);
}
/** From the stage's own numbers to those of the park. */
const onto = (g: THREE.BufferGeometry) => g.rotateY((-LOOK * pi) / 180).translate(STAGE[0], 0, STAGE[1]);
/** The wings with the restrooms and the dressing room: ribbed steel on a base of concrete, flat roofs. The land falls away behind the stage, so the restrooms lie lower, level with the path to their doors. */
function wings(base: Parts, steel: Parts) {
  const dark = 0x3a3733;
  for (const [x, z, w, d, foot] of [[7.2, 9.6, 8.2, 6, SILL], [-6.6, 8.8, 5.6, 2.9, BOARDS]] as [number, number, number, number, Foot][]) {
    const put = (...g: Parts) => steel.push(...on(foot, ...g.map(onto))); base.push(...on(foot, onto(block(w + 0.1, 3.2, d + 0.1, x, -1.1, z, 0x7d7a72)))); put(block(w, 2.9, d, x, 1.9, z, 0x5e564b), block(w + 0.7, 0.24, d + 0.7, x, 3.45, z, dark));
    for (const s of sides) {
      for (const u of row(Math.round(w / 0.4), w - 0.1)) put(bare(block(0.06, 2.8, 0.05, x + u, 1.9, z + s * (d / 2 + 0.02), 0x6d6457), (_, y, q) => Math.abs(y) > 0.9 || q * s < -0.9));
      for (const u of row(Math.round(d / 0.4), d - 0.1)) put(bare(block(0.05, 2.8, 0.06, x + s * (w / 2 + 0.02), 1.9, z + u, 0x6d6457), (q, y) => Math.abs(y) > 0.9 || q * s < -0.9));
    }
  }
  for (const x of DOORS) steel.push(...on(SILL, ...[block(1.24, 2.3, 0.06, x, 1.66, 12.63, dark), block(1.04, 2.15, 0.08, x, 1.6, 12.66, 0x9a5f3d), block(0.05, 0.5, 0.07, x + 0.4, 1.5, 12.73, 0xb9bab6), block(0.3, 0.3, 0.02, x - 0.2, 2.2, 12.71, 0xe4e2da), block(1.4, 0.08, 0.9, x, 2.95, 13, dark)].map(onto)));
  // A landing in front of the doors that runs out onto the path as a ramp.
  const wide = [2.9, 2.9, 4.2, 5.4, 7.2, 9, 10.4, 11.5, 11.5]; base.push(skin([12.5, 13.9, 15.4].map((z, i) => wide.map((x, k): Corner => { const y = k % 8 ? 0 : -1, [u, v] = onStage(x, z); return i < 2 ? [u, 0.51 + y, v, SILL] : [u, 0.03 + y, v, at(u, v)]; })), (i, k) => (i ? [0xa6a094, 0x9f998d][k % 2] : 0xaca699)));
}
/** The lamps over the doors of the restrooms and under the ribs of the roof. */
const strips = () => [...on(SILL, ...DOORS.map((x) => onto(block(0.7, 0.04, 0.1, x, 2.89, 13.1, 0xffeccb)))), ...on(BOARDS, ...sides.flatMap((s) => [0.24, 0.42, 0.6, 0.78].map((v) => { const [x, y, z] = leafAt(s * 0.42, v), [a, b, c] = leafAt(s * 0.7, v + 0.1); return onto(line([x, y - 0.13, z], [a, b - 0.13, c], 0.035, 0xffeccb)); })))];
/** Folding chairs and blankets that people have brought along. They stand on the lawn, which climbs away from the stage. In the numbers of the park. */
function camp(p: Parts, steel: Parts) {
  SHOW.forEach(([x, z, look, [doing]], i) => {
    if (!doing.startsWith('sit')) return;
    const c = [0x2f5d86, 0xa8392f, 0x3f6b46, 0x35383d, 0xc48a35][Math.floor(hash(i, 3) * 5)], parts = [block(0.5, 0.03, 0.54, 0, 0.41, 0.06, c), dye(box(0.5, 0.52, 0.03), c).rotateX(0.22).translate(0, 0.68, 0.38)];
    for (const s of sides) parts.push(line([s * 0.26, 0, -0.2], [s * 0.26, 0.6, 0.24], 0.014, 0x2a2b2d, 0.014, 3), line([s * 0.26, 0, 0.26], [s * 0.26, 0.6, -0.22], 0.014, 0x2a2b2d, 0.014, 3), block(0.06, 0.02, 0.46, s * 0.27, 0.62, 0.02, 0x2a2b2d));
    steel.push(...on(at(...onStage(x, z)), ...parts.map((g) => bare(g, under).translate(0, 0, -0.13).rotateY((-look * pi) / 180).translate(x, 0, z)).map(onto)));
  });
  for (const [i, [x, z]] of ([[-7.8, -19.6], [2.4, -18.9], [7.6, -25.8], [-4.6, -25]] as P2[]).entries()) { const n = 4, q = (a: number, b: number): Corner => { const u = x + (a / n - 0.5) * 2.1, v = z + (b / n - 0.5) * 1.7; const [e, f] = onStage(u, v); return [e, 0.035, f, at(e, f)]; }; p.push(skin(Array.from({ length: n + 1 }, (_, a) => Array.from({ length: n + 1 }, (_, b) => q(a, b))), (a, b) => [[0x8c2f2c, 0xd8cdb6], [0x2f4d6b, 0xb9c4c9], [0x55703f, 0xd9cf9e], [0x6a3f6b, 0xcab7c6]][i][(a + b) % 2])); }
}

// ---- The dahlias ----

const GARDEN: P2[] = [[93.29, -111.31], [88.06, -110.9], [81.22, -112.92], [77.6, -116.94], [76.39, -120.56], [76.39, -127.4], [62.71, -135.45], [59.49, -139.07], [58.68, -141.89], [59.49, -146.32], [61.1, -147.53], [80.01, -128.21]], PLOT_: P2 = [73, -131];
const inside = (p: P2[], x: number, z: number) => { let hit = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit; return hit; };
function dahlias() {
  const green = sown(), HUES = [0xfff6ea, 0xd62f26, 0xff8f62, 0x861a74, 0xffdc6a, 0xffa9b8, 0xcc2856, 0xffb768];
  // The rows run across the bed, three and then a strip to walk on. Each sort has a few plants side by side.
  for (let r = 0, k = 0; r < 38; r++) for (let c = 0; c < 48; c++) {
    const u = (c - 24) * 1.02 + 0.25 * (hash(r, c) - 0.5), v = (r - 19) * 1.08 + (r % 4 > 2 ? 0.5 : 0), x = 75.5 + u * 0.66 - v * 0.75, z = -129 - u * 0.75 - v * 0.66; if (r % 4 === 3 || !inside(GARDEN, x, z)) continue;
    const sort = Math.floor(c / 3), f = at(x, z), hue = HUES[Math.floor(hash(sort, r, 3) * 8)], high = 0.85 + 0.45 * hash(r, c, 2), size = 0.055 + 0.045 * hash(sort, r, 4), round = hash(sort, r, 5) < 0.6; k++;
    green.earth(x, 0.035 + 0.004 * (k % 6), z, 1.95, k * 1.7, 0xffffff); green.bush(x, 0, z, 1.3, high, k, [0xffffff, 0xdfe8cc, 0xeef4d4][k % 3], f);
    green.upright('plain', x + 0.12, 0, z, 0.036, high + 0.45, k, 0xb8a582, f);
    // The blossoms stand on bare stems above the leaves, the lower ones among them.
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + k, d = 0.08 + 0.36 * hash(k, i), y = high * (i < 4 ? 1.1 + 0.2 * hash(i, k) - 0.25 * d : 1 - 0.75 * d), s = size * (0.8 + 0.3 * hash(i, k, 2)), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d;
      if (i < 4) green.stalk(X, high * 0.7, Z, y - high * 0.7, a, 0x7f9a4a, f); if (round && i < 4) green.ball(X, y, Z, s, a, hue, f); else if (round) green.bloom('ball', X, y, Z, s, a, 0.3, hue, f, true); else green.bloom('star', X, y, Z, s * 1.15, a, 0.35 + 0.5 * hash(k, i, 3), hue, f, true);
    }
  }
  return placed(PLOT_, green.mesh());
}

// ---- Everybody ----

/** Who stays in one place: where, which way they look (in degrees), what they do, and how high they sit. */
type Stay = [x: number, z: number, look: number, ways: Doing[], up?: number];
const ring = (x: number, z: number, n: number, r = 0.62): Stay[] => Array.from({ length: n }, (_, i): Stay => { const a = (i / n) * 360 + x * 40; return [x + Math.sin((a * pi) / 180) * r, z - Math.cos((a * pi) / 180) * r, a + 180, i % 2 ? ['standL', 'talk', 'drink'] : ['talk', 'standR', 'clasp']]; });
/** On the wall of the terrace, looking at the sunset. */
const watch = ([-0.5, -0.46, -0.4, -0.33, 0.31, 0.35, 0.44, 0.49] as number[]).map((a, i): Stay => { const [x, z] = view(a); return [x, z, 242.4 - (a * 180) / pi, i % 3 ? ['sit', 'sitTalk'] : ['sitCup', 'sit']]; });
const PARK: Stay[] = [...watch, ...[-0.105, -0.075, 0.1].map((a, i): Stay => { const [x, z] = view(a, ARC - 0.6); return [x, z, 242, [['snap', 'standL'], ['clasp', 'standR'], ['hip', 'snap']][i] as Doing[]]; }), ...ring(17.6, 40.2, 3), ...ring(0.6, 50.2, 2, 0.5), [4.6, 60.6, 262, ['drink', 'standL']], [-62.4, 18.6, 172, ['snap', 'straps']], [-116.6, 25.2, 160, ['pockets', 'standR']],
  ...[[1, 0.45], [1, -0.4], [4, 0], [6, 0.5], [8, 0.2]].map(([i, off], k): Stay => { const [x, z, look] = BENCHES[i], a = (look * pi) / 180; return [x + Math.cos(a) * off - Math.sin(a) * 0.03, z + Math.sin(a) * off + Math.cos(a) * 0.03, look, k % 2 ? ['sitText', 'sit'] : ['sit', 'sitTalk', 'sitCup']]; }),
  ...PONDS.flatMap(({ x, z, r }): Stay[] => PERCH.map((a, i): Stay => [x + Math.cos(a) * (r + 0.75), z + Math.sin(a) * (r + 0.75), (Math.atan2(Math.cos(a), -Math.sin(a)) * 180) / pi, i % 2 ? ['sitText', 'sit'] : ['sit', 'sitTalk']])), ...ring(-24.8, -161.6, 3), ...ring(20, -51.4, 2, 0.5)];
const VISITORS: Stay[] = [[-13.6, -180, 215, ['snap', 'standL']], [-19.6, -179.6, 160, ['read', 'standR']], ...ring(-11.6, -201.6, 3), [-24.2, -201.6, 340, ['hip', 'standL']], [-6.4, -203.2, 10, ['snap', 'standR']]];
/** A trio, and those who came to hear it: some stand, most sit on their blankets. */
const LAWN: P2[] = [[-6.5, -17], [-2.2, -15.6], [3.6, -16.4], [8.2, -18.5], [-9.6, -22.6], [-3.8, -21.4], [1, -21.8], [6, -23.2], [-1.4, -27.2], [4.4, -28.4], [-7.2, -28.8]];
const SHOW: Stay[] = [[0.95, -2.7, 0, ['busk']], [-0.9, -3.2, 4, ['strum']], [0, -4.1, 0, ['talk', 'clap']], ...LAWN.flatMap(([x, z], i): Stay[] => [[x - 0.42, z, 184, i % 3 ? ['sit', 'sitTalk'] : ['sitCup']], [x + 0.42, z + 0.1, 176, i % 2 ? ['sitTalk', 'sit'] : ['sit', 'sitText']]] as Stay[]), ...[[-12, -19.4], [-11, -20.2], [11.6, -21], [12.4, -20], [0.4, -32.6], [-0.9, -33], [9.5, -30]].map(([x, z], i): Stay => [x, z, 180 + x, i % 2 ? ['clap', 'standL'] : ['drink', 'clap']])];
const GROWERS: Stay[] = [[74.6, -122.6, 95, ['snap', 'standL']], [73.6, -123.7, 100, ['clasp', 'standR']], [59.4, -135.2, 140, ['read', 'hip']], [82.6, -125, 245, ['hip', 'snap']]];
interface One { stay: Stay; dress: Dress; act: Act; next: number; look: number; aim: number }
/** Draws them with everybody else in the city. to: from the numbers of the stay to the numbers of the park; foot: how high a floor lies above the model's middle, or null for the land. */
function folk(o: THREE.Object3D, world: World, stays: Stay[], middle: P2, foot: (i: number) => number | null) {
  const mine: World['bystanders'][number] = { x: 0, z: 0, bodies: [] }; let all: One[] = []; world.bystanders.push(mine);
  mine.show = (dt, walkers, me) => {
    const { crowd, chill } = walkers; mine.bodies.length = 0; mine.x = me.x; mine.z = me.z; if (!crowd.cast.length) return;
    if (!all.length) stays.forEach((stay, i) => {
      const plays = stay[3][0] === 'busk' || stay[3][0] === 'strum', d = plays ? dress(hash(i, 31), crowd.cast[8], 8, 0) : unlike(all.slice(-4).map((q) => q.dress).reverse(), crowd.cast, chill);
      if (stay[3][0].startsWith('sit') || plays) d.kit &= ~(bit('pack') | bit('purse')); if (plays) d.kit |= bit('guitar'); const act = new Act(hash(i, 11)); act.to(stay[3][0], hash(i, 12)); all.push({ stay, dress: d, act, next: 3 + 9 * hash(i, 13), look: 0, aim: 0 });
    });
    all.forEach((q, i) => {
      const [x, z, look, doing, up = 0] = q.stay, u = o.position.x + x - middle[0], v = o.position.z + z - middle[1], away = Math.hypot(u - me.x, v - me.z); if (away > 120) return;
      q.act.step(dt, 0); if ((q.next -= dt) < 0) { q.next = 4 + Math.random() * 9; q.act.to(doing[Math.floor(Math.random() * doing.length)]); q.aim = (Math.random() - 0.5) * 1.3; } q.look += clamp((q.aim - q.look) * 3, -2, 2) * Math.min(dt, 0.1);
      if (away < 6) mine.bodies.push(u, v, 0.26); const f = foot(i); crowd.put(q.dress, q.act, u, (f === null ? world.land(u, v) + 0.04 : o.position.y + f) + up, v, (look * pi) / 180, away, q.look, HOLDS[q.act.doing] ?? 0, /* on a wall there is no shadow under the feet */ f !== null && doing[0].startsWith('sit') ? 1e-6 : 0, 0, undefined, f !== null && !doing[0].startsWith('sit') ? (o.userData.night as number) ?? 0 : 0);
    });
  };
}
/** The survey from the air took these for trees: the statue, the Black Sun and the corners of the stage. */
const NO_TREES: [number, number, number][] = [[CIRCLE[0] + 1, CIRCLE[1], 3], [SUN[0] + 0.9, SUN[1] + 1.1, 1.6], [-125.5, -21.6, 1.5], [-120.7, -10.2, 1.5]];
function uproot(world: World, x0: number, z0: number) {
  const t = world.tile(x0, z0)?.data; if (!t || t.trees === cleared.get(world)) return;
  const keep = Array.from({ length: t.trees.length / 6 }, (_, i) => i).filter((i) => !NO_TREES.some(([x, z, r]) => Math.hypot(t.trees[i * 6] - x0 - x, t.trees[i * 6 + 2] - z0 - z) < r));
  fell(t, keep); cleared.set(world, t.trees);
}
/** The map lays its own kerb around all water, and a railing with rings where the bank is steep. Both are in the mesh of its roofs. Here the model has its own, so theirs are folded to nothing. */
function fold(world: World, x0: number, z0: number) {
  for (const { data, group: tile, roofs } of world.tiles.values()) {
    if (!roofs || folded.has(roofs)) continue; folded.add(roofs);
    const { pos, idx } = roofs, X = data.x - x0, Z = data.z - z0; let any = false;
    const mine = Uint8Array.from({ length: pos.length / 3 }, (_, i) => {
      const x = pos[i * 3] + X, z = pos[i * 3 + 2] + Z; if (x < -156 || x > 46 || z < -21 || z > 156) return 0;
      return +(PONDS.some((q) => Math.abs(Math.hypot(x - q.x, z - q.z) - q.r) < 1.7) || RIM.some(([a, b], k) => { const [c, d] = RIM[(k + 1) % N], u = c - a, v = d - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1); return Math.hypot(a + u * t - x, b + v * t - z) < 1.6; }));
    });
    for (let t = 0; t < idx.length; t += 3) if (mine[idx[t]] && mine[idx[t + 1]] && mine[idx[t + 2]]) { idx[t + 1] = idx[t + 2] = idx[t]; any = true; }
    const index = any && (tile.children as THREE.Mesh[]).find((m) => m.geometry?.index?.count === idx.length && m.geometry.attributes.position.count === mine.length)?.geometry.index; if (index) { index.array = idx; index.needsUpdate = true; }
  }
}
const folded = new WeakSet<object>(), cleared = new WeakMap<World, Float32Array>(), met = new WeakMap<THREE.Object3D, World>();
const visit = (stays: Stay[], middle: P2, foot: (o: THREE.Object3D, i: number) => number | null = () => null): Landmark['visit'] => (o, _t, _n, _x, _z, world) => { if (met.get(o) !== world) { met.set(o, world); folk(o, world, stays, middle, (i) => foot(o, i)); } uproot(world, o.position.x - middle[0], o.position.z - middle[1]); if (middle === MIDDLE) fold(world, o.position.x - middle[0], o.position.z - middle[1]); return false; };
/** The people of the stage in the numbers of the park. */
const showing = SHOW.map(([x, z, look, ways_, up]): Stay => [...onStage(x, z), look + LOOK, ways_, up] as Stay);
/** How high the wall of the terrace and the copings of the ponds lie: people sit on them. */
const seats = (g: Ground) => PARK.map(([x, z, , [doing]], i) => { if (i < watch.length) return TERRACE(g) + 0.05; const pond = doing.startsWith('sit') && PONDS.find((p) => Math.hypot(x - p.x, z - p.z) < 9); return pond ? coping(pond, Math.atan2(z - pond.z, x - pond.x))(g) - 0.15 : null; });
const lit = (o: THREE.Object3D, night: number, power: number) => { shine(o, night, power); const g = o.getObjectByName('glow') as THREE.Mesh | undefined; if (g) { g.visible = night > 0.02; (g.material as THREE.MeshBasicMaterial).opacity = night; } };
const post = ([x, z]: P2) => rect(0.55, 0.55, x, z), yews = (a: number, r: number): P2 => [TOWER[0] + Math.sin(a) * r, TOWER[1] + Math.cos(a) * r];
const turned = (w: number, d: number, look: number, x: number, z: number) => rect(w, d).map(([u, v]): P2 => { const a = (look * pi) / 180; return [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)]; });

export const VOLUNTEER_PARK: Landmark[] = [
  { name: 'Volunteer Park Reservoir', ...spot(MIDDLE), look: 0, build: reservoir, spots: [[HOUSE[0] - MIDDLE[0], HOUSE[1] - MIDDLE[1], 6]],
    body: [RIM.map(([x, z], i): P2 => [x + OUT[i][0] * 1.32, z + OUT[i][1] * 1.32]), long(4.7).map(([x, z]): P2 => [x + HOUSE[0], z + HOUSE[1]]), ...LAMPS.map(post), ...BASKETS.map(post), ...PONDS.map(({ x, z, r }) => ngon(r + 1.17, 20, 0, x, z)), post(POLE), rect(2.4, 2.4, ...BURKE),
      ...BENCHES.map(([x, z, look]) => turned(1.95, 0.5, look, x, z)), ...FORECOURT.map(([x, z], i) => (i % 2 ? turned(2.16, 1.26, 242, x, z) : post([x, z]))), ...sides.map((s) => [...row(7, 1.1).map((a) => yews(s * (a + 0.73), 15.6)), ...row(7, 1.1).reverse().map((a) => yews(s * (a + 0.73), 19.6))]), ...sides.map((s) => [view(s * 0.14), view(s * 0.34), view(s * 0.54), view(s * 0.54, ARC - 0.4), view(s * 0.34, ARC - 0.4), view(s * 0.14, ARC - 0.9)])].map((p) => moved(p, MIDDLE)),
    fit(o, land) { const g = groundOf(o, MIDDLE, land); settle(o, g); o.userData.seats = seats(g); o.userData.bed = g; },
    move(o, time, night) { lit(o, night, 2.2); swim(o, time); }, visit: visit(PARK, MIDDLE, (o, i) => (o.userData.seats as (number | null)[] | undefined)?.[i] ?? null) },
  { name: 'William H. Seward Monument', ...spot(CIRCLE), look: 180, body: [ngon(2.75, 16), ...sides.map((s) => rect(17, 3.6, s * 12 + 0.8, 22.6))], build: circle, fit(o, land) { settle(o, groundOf(o, CIRCLE, land)); }, move(o, _t, night) { flood(o, night, 0xffdcae, 0.35, 9); }, visit: visit(VISITORS, CIRCLE) },
  { name: 'Volunteer Park Amphitheater', ...spot(STAGE), look: LOOK, spots: [[0, 0, 7], [7, 9.7, 5], [-6.6, 8.8, 5]], body: [[[-7.6, 6.4], [-7.6, -5.2], [-4, -6.7], [0, -7.4], [4, -6.7], [7.6, -5.2], [7.6, 6.4]], rect(8.4, 6.2, 7.2, 9.6), rect(5.8, 3.1, -6.6, 8.8)], build: amphitheater,
    fit(o, land) { const y = groundOf(o, STAGE, land); settle(o, y); o.userData.floor = BOARDS(y) + 0.45; },
    move(o, _t, night) { o.userData.night = night; flood(o, night, 0xffd6a0, 0.22, 7); flood(o.getObjectByName('soffit')!, night, 0xffd6a0, 0.75, 60); }, visit: visit(showing, STAGE, (o, i) => (i < 3 ? (o.userData.floor as number) ?? 0.45 : null)) },
  { name: 'Volunteer Park Dahlia Garden', ...spot(PLOT_), look: 0, body: [moved(GARDEN, PLOT_)], build: dahlias, fit(o, land) { settle(o, groundOf(o, PLOT_, land)); }, visit: visit(GROWERS, PLOT_) },
];
