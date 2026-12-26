import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import type { World } from '../../../src/world';
import { hash } from '../../../src/shared/geo';
import { THING } from '../../../src/shared/types';
import { group, type P3 } from '../../../src/landmarks/kit';
import { makeRoom as clearView } from '../../../src/scene/materials';

// The street trees of Lincoln Avenue and the lights that the town winds into them every fall.
// Where they stand, how high they are and how far they reach was measured, tree by tree, in the public domain laser scan of the
// USGS (3DEP, CO_CONMGaps_D24, tile 13TCE4483, flown in September 2024). The real kerb lies about 1.5 m farther out than the one of
// the game, so each tree keeps its distance from the kerb (between 1.1 and 1.9 m), not from the middle of the street.
// How the branches fork, the bulbs and their colour (warm white) are estimates. Free pictures of the street show trees that split into steep
// stems at about a man's hip (Jeffrey Beall, Fifth Street; Rory Clow, Winter Carnival). A third of the row does so here, away from the shop signs.
// The city only says that there are lights in the trees on both sides from 3rd to 12th Street, new ones each year.

type Tree = [x: number, behind: number, top: number, reach: number, fork: number];
/** Metres along the street from Ninth towards Third, distance behind the kerb (- on the north-east side), height of the top, reach of the crown, height of the first branches: below 1.4 the trunk splits into stems there. */
const TREES: Tree[] = [
  [-337.8, -1.1, 9.1, 4.2, 2.6], [-330.8, -1.1, 3.6, 1.5, 0.8], [-323.5, -1.1, 5.9, 2.8, 1.2], [-303.4, -1.1, 6.9, 4.2, 2.6], [-174.1, -1.6, 5.4, 2.2, 1.2], [-141.7, -1.5, 6.2, 2.6, 1.3],
  [-95.5, -1.1, 4.6, 1.5, 1.9], [-85.7, -1.1, 4.6, 2, 1.1], [-58.8, -1.7, 4.2, 1.6, 2.2], [-25.8, -1.1, 5.7, 2.6, 2.5], [-19.5, -1.1, 4.5, 2.4, 2.3], [16.2, -1.4, 3.9, 1.7, 2],
  [34.7, -1.2, 4.6, 1.8, 2.4], [41.2, -1.6, 5.1, 2.1, 2.4], [51.5, -1.3, 5.2, 2.8, 2.4], [64.4, -1.6, 4.5, 1.7, 2.2], [81.5, -1.5, 4.8, 1.35, 3.2], [90.6, -1.3, 6, 2.6, 2.5], [98.2, -1.1, 4.7, 3, 2.3],
  [129.3, -1.1, 6.8, 2.6, 2.6], [134, -1.1, 6.4, 2.7, 2.6], [145, -1.2, 3.2, 1, 1.9], [152.1, -1.5, 7.1, 3.5, 2.6], [164, -1.6, 6.6, 2.8, 2.6], [172.5, -1.4, 7.1, 3.5, 2.6], [207.2, -1.3, 6.4, 2.8, 2.6], [212.8, -1.3, 6.7, 2.9, 2.6],
  [277.1, -1.9, 3.9, 1, 1.8], [292.6, -1.1, 5, 2.4, 1], [312.1, -1.1, 3.5, 1.5, 0.8], [363, -1.7, 5.1, 2.1, 1.1], [397.5, -1.9, 4.8, 1.9, 1.2], [437.4, -1.9, 3.3, 1, 0.8],
  [479, -1.9, 5.7, 3, 2.6], [493, -1.9, 5.5, 2.7, 2.4], [516.1, -1.9, 5.9, 3.3, 2.5], [556.7, -1.9, 5, 2.6, 1],
  [-317.4, 1.9, 4.6, 1.8, 0.9], [-270.5, 1.9, 8.1, 4.1, 2.6], [-262.3, 1.1, 6.8, 3.9, 1.3], [-171.3, 1.9, 4.8, 1.3, 1], [-150.3, 1.9, 5.3, 1.6, 2.4], [-143.6, 1.9, 4.7, 1.4, 2.2], [-131, 1.9, 4.7, 1.7, 1],
  [-95.8, 1.9, 5.6, 2.1, 2.4], [-82.7, 1.9, 5.5, 1.8, 2.3], [-72.6, 1.9, 6.6, 2.1, 2.5], [-69.1, 1.9, 6.6, 2, 2.6], [-49.4, 1.7, 7.4, 2.5, 2.6], [-35.6, 1.2, 8.2, 5, 2.6], [-16.6, 1.3, 8, 4.5, 2.6], [18.9, 1.4, 7.4, 3.7, 2.6], [26.9, 1.9, 6.2, 3, 2.6],
  [46.9, 1.4, 5.1, 2.2, 2.4], [59.8, 1.8, 5.6, 2.3, 2.6], [67, 1.6, 8.3, 2.6, 2.6], [91.6, 1.1, 3.7, 1.4, 1.9], [99.4, 1.4, 5.2, 2.1, 2.3], [135.6, 1.2, 6.5, 2.8, 2.4], [154.8, 1.6, 5.6, 1.8, 2.5], [162.2, 1.1, 9.2, 5.2, 2.6],
  [178.8, 1.5, 5.1, 2.4, 2.5], [187.7, 1.4, 5.8, 2.9, 1.2], [196.9, 1.7, 5.9, 2.5, 2.6], [205.7, 1.7, 6.1, 2.6, 2.6], [215.3, 1.4, 6.1, 2.4, 2.6], [253.3, 1.2, 5.8, 2.3, 2.3], [296.4, 1.9, 3.5, 1.2, 0.9], [319.3, 1.4, 4.1, 1.6, 2], [332, 1.5, 5.8, 3, 1.2],
  [368, 1.1, 4.1, 1.5, 0.9], [387.5, 1.1, 3.6, 1.2, 0.9], [413.6, 1.1, 5.2, 1.8, 1.2], [426.8, 1.1, 4.9, 2, 1.1], [482.2, 1.1, 6.7, 4.2, 1.3], [490, 1.9, 3.2, 1, 1.8], [510.2, 1.1, 7.1, 3.8, 2.6], [525.8, 1.1, 6.9, 3, 1.3], [561.8, 1.1, 5.8, 2, 1.2],
  [597.9, 1.1, 3.3, 1.3, 1.9], [606.1, 1.7, 3.7, 1.3, 0.9], [617.1, 1.6, 3.5, 1.4, 2], [625.4, 1.8, 3.5, 1.4, 0.8],
  // The scan ends here. These go on with the same row up to Third and are guesses.
  [635, 1.6, 3.6, 1.4, 2], [644.4, 1.6, 3.5, 1.3, 1.9], [654, 1.6, 3.7, 1.4, 0.8], [663.2, 1.6, 3.4, 1.4, 1.9], [672.8, 1.6, 3.6, 1.3, 2],
];
// At Steamboat Trading we trimmed the tree and moved it from 76.6 to 81.5 beside the bicycle rack to clear the sign.
// Moved or cut back: the tree at 332 really stands at 334.5, but the game keeps nine metres free at the corner of Sixth. Those at 34.7 and 41.2 stand
// at 30.4 and 37.4, right in the view from Ninth to the yellow board of F.M. Light. The one at 67 reaches 4.1 m and would hide the Chief Theater.
/** Four more real trees stand closer to Ninth than this. They are left out to keep the view down Ninth to the ski jumps wide open. */
const OPEN = 25;
/** From the ground of the map up to the pavement, until the street itself has told. */
const STEP = 0.17;
/** Up to here from the middle of the street the trees of the map are taken away. Behind it lie gardens and lawns. */
const ROOM = 12.4;
/** Half the length of what is not round, by the number of the THING. */
const LONG: Record<number, number> = { [THING.bench.id]: 0.75, [THING.rack.id]: 0.95, [THING.bikes.id]: 1.6 };
/** From the middle of the street to its kerb, where the snowplough leaves a ridge. */
const KERB = 9;
/** The street of the map is not quite straight: metres along it, and how far its middle lies to the south-west there. */
const BENDS: [number, number][] = [[-345, 1.53], [-12, 0], [255, 0.02], [350, 0.7], [450, 0.07], [690, -0.98]];
const middle = (x: number) => { const i = Math.max(1, BENDS.findIndex(([b]) => b > x)), [a, p] = BENDS[i - 1], [b, q] = BENDS[i]; return p + (q - p) * (x - a) / (b - a); };
/** Those that are planted, with the distance from the straight line through Ninth instead of the one from the kerb. */
const ROW = TREES.filter(([x]) => Math.abs(x) > OPEN).map(([x, d, ...more]): Tree => [x, d + Math.sign(d) * KERB + middle(x), ...more]);
/** How bright the lights are, all of them together: bulbs, bark, twigs and the patch on the ground. Chosen in the game, where 1 looked dull from a block away. */
const GLOW = 1.8;
/** The wire goes round four times in one piece of the bark picture, with 19 bulbs on the way, so that each bulb lights the bark where it hangs. */
const TURNS = 4, BULBS = 19;
/** Parts of the bark picture from left to right: with wire, thin twigs, white, and the grate. */
const WIRED = [0, 0.5], THIN = [0.53, 0.61], WHITE = 0.67, GRATE = [0.722, 0.978, 0.488, 0.996];

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w; c.height = h; g.lineCap = g.lineJoin = 'round'; draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** Grey-brown bark, with the dark wire in winter. glow: the light that the bulbs throw on it. */
function barkPicture(wire: boolean) {
  const map = canvas(1024, 512, (g) => {
    g.fillStyle = '#5e5751'; g.fillRect(0, 0, 650, 512);
    for (let i = 0; i < 420; i++) {
      const x = hash(i, 1) * 640, y = hash(i, 2) * 512, l = 16 + hash(i, 3) * 80, dark = hash(i, 4) < 0.56;
      g.strokeStyle = dark ? `rgba(38,30,25,${0.2 + hash(i, 5) * 0.4})` : `rgba(176,163,148,${0.1 + hash(i, 5) * 0.28})`; g.lineWidth = 1.5 + hash(i, 6) * 4.5; g.beginPath();
      // What reaches over the lower edge goes on at the upper one.
      for (const b of y + l > 512 ? [0, -512] : [0]) { g.moveTo(x, y + b); g.quadraticCurveTo(x + (hash(i, 7) - 0.5) * 16, y + b + l / 2, x + (hash(i, 8) - 0.5) * 10, y + b + l); }
      g.stroke();
    }
    if (wire) for (const [off, wide, colour] of [[4, 5, 'rgba(20,14,12,.45)'], [0, 3.4, '#152019']] as [number, number, string][]) {
      g.strokeStyle = colour; g.lineWidth = wide; g.beginPath();
      for (let k = -1; k < TURNS + 1; k++) { g.moveTo(0, 512 - k * 128 + off); g.lineTo(512, 384 - k * 128 + off); }
      g.stroke();
    }
    g.fillStyle = '#fff'; g.fillRect(650, 0, 84, 512);
    g.fillStyle = '#2b2622'; g.fillRect(734, 0, 290, 512);
    g.strokeStyle = '#6b6a68'; g.lineWidth = 9;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(870, 132, 24 + k * 26, 0, 7); g.stroke(); }
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(870 + Math.cos(a) * 24, 132 + Math.sin(a) * 24); g.lineTo(870 + Math.cos(a) * 128, 132 + Math.sin(a) * 128); g.stroke(); }
    g.strokeRect(740, 4, 260, 256);
  });
  const glow = canvas(512, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256);
    if (!wire) return;
    g.save(); g.beginPath(); g.rect(0, 0, 256, 256); g.clip();
    g.fillStyle = '#382616'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < BULBS; k++) for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) {
      const x = ((k * TURNS / BULBS) % 1) * 256 + a, y = 256 - (k / BULBS) * 256 + b; if (x < -36 || x > 292 || y < -36 || y > 292) continue;
      const r = g.createRadialGradient(x, y, 1, x, y, 36); r.addColorStop(0, 'rgb(255,204,134)'); r.addColorStop(0.3, 'rgb(142,96,48)'); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r; g.fillRect(x - 36, y - 36, 72, 72);
    }
    g.globalCompositeOperation = 'multiply'; g.drawImage(map.image as HTMLCanvasElement, 0, 0, 512, 512, 0, 0, 256, 256);
    g.restore();
    // A little of it still reaches the thin wood and the snow at the foot. That is as bright at its edge as the patch around it, and brighter at the trunk.
    g.fillStyle = '#1c110a'; g.fillRect(264, 0, 56, 256); const up = g.createLinearGradient(0, 24, 0, 232); up.addColorStop(0, '#4c3216'); up.addColorStop(0.45, '#5c3f1c'); up.addColorStop(1, '#85602c'); g.fillStyle = up; g.fillRect(324, 0, 42, 256);
  });
  for (const t of [map, glow]) t.wrapT = THREE.RepeatWrapping;
  return { map, glow };
}
/** Two sprays of the finest twigs, growing from left to right: a shoot, its side shoots, and the short spurs on those. Only the shapes count, see soft(). */
const twigPicture = () => canvas(1024, 512, (g) => {
  g.strokeStyle = '#7a6c5f';
  for (const k of [0, 1]) {
    // All twigs of one order are one stroke, which is quick.
    const order = [new Path2D(), new Path2D(), new Path2D()];
    const twig = (x: number, y: number, a: number, l: number, id: number, o: number) => {
      const n = [8, 5, 3][o]; let b = a; order[o].moveTo(x, y);
      for (let i = 0; i < n; i++) {
        b += (hash(id, i, 11) - 0.5) * 0.4 - (b - a) * 0.2; x += Math.cos(b) * l / n; y += Math.sin(b) * l / n; order[o].lineTo(x, y);
        if (o < 2) for (const s of o ? [i % 2 ? 1 : -1] : [-1, 1]) if (hash(id, i, s + 14) > 0.08) twig(x, y, b + s * (0.42 + hash(id, i, s + 16) * 0.42), l * (o ? 0.42 : 0.56) * (1 - i * 0.075), id * 7 + i * 2 + s + 3, o + 1);
      }
    };
    twig(k * 512, 256, 0, 440, 31 + k * 40, 0);
    g.save(); g.beginPath(); g.rect(k * 512 + 4, 4, 504, 504); g.clip(); order.forEach((p, o) => { g.lineWidth = [8, 4, 2.7][o]; g.stroke(p); }); g.restore();
  }
});
/** Loose bunches of small light green leaves. */
const leafPicture = () => canvas(512, 512, (g) => {
  for (let i = 0; i < 620; i++) {
    const bunch = i % 9, a = bunch * 2.4, r = bunch ? 70 + hash(bunch, 21) * 84 : 0, b = hash(i, 22) * 6.283, q = hash(i, 23) ** 0.6 * 78, k = 0.62 + 0.38 * (i / 620) + hash(i, 24) * 0.16;
    g.fillStyle = `rgb(${Math.round(82 * k)},${Math.round(110 * k)},${Math.round(58 * k)})`; g.beginPath();
    g.ellipse(256 + Math.cos(a) * r + Math.cos(b) * q, 256 + Math.sin(a) * r + Math.sin(b) * q, 13 + hash(i, 25) * 7, 6 + hash(i, 26) * 3.4, hash(i, 27) * 6.283, 0, 7); g.fill();
  }
});
/** One bulb: a sharp point and a weak halo. The colour is light that is added, alpha is what hides the bark behind it, so by day only the dull glass is left. */
function bulbPicture() {
  const n = 64, a = new Uint16Array(n * n * 4), half = THREE.DataUtils.toHalfFloat;
  // One quarter is worked out, the other three are the same turned over.
  for (let j = 0; j < 32; j++) for (let i = 0; i <= j; i++) {
    const r = Math.sqrt((i + 0.5) ** 2 + (j + 0.5) ** 2) / 32; if (r >= 1) continue;
    const core = 1 - THREE.MathUtils.smoothstep(r, 0.09, 0.17), halo = 0.012 * (1 - r) ** 2 / (0.1 + r), c = [half(core + halo), half(core + halo * 0.66), half(core + halo * 0.32), half(core)];
    for (const [x, y] of [[i, j], [j, i]]) for (const u of [32 + x, 31 - x]) for (const v of [32 + y, 31 - y]) a.set(c, (v * n + u) * 4);
  }
  const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** A soft round patch of light. */
function patchPicture() {
  const n = 64, a = new Uint8Array(n * n * 4).fill(255);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.min(1, Math.hypot(i - 31.5, j - 31.5) / 31), o = (j * n + i) * 4; a.fill(Math.round(255 * (1 - r * r) ** 2 / (1 + 5 * r * r)), o, o + 3); }
  const t = new THREE.DataTexture(a, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/** The points of one mesh. Where each tree begins is noted, because its height follows the ground later. */
class Heap {
  n = 0; readonly from: number[] = []; private pos: Float32Array; private nor: Float32Array; private uv: Float32Array; private col: Float32Array;
  constructor(private room: number, private points = false) {
    const faces = points ? 0 : room;
    this.pos = new Float32Array(room * 3); this.nor = new Float32Array(faces * 3); this.uv = new Float32Array(faces * 2); this.col = new Float32Array(faces * 3);
  }
  /** Twice the room. Without it a full list would drop what does not fit and say nothing. */
  private grow() { this.room *= 2; for (const k of ['pos', 'nor', 'uv', 'col'] as const) { const a = new Float32Array(this[k].length * 2); a.set(this[k]); this[k] = a; } }
  put(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c = 1) {
    if (this.n === this.room) this.grow();
    const i = this.n++, o = i * 3, p = this.pos, q = this.nor, t = this.col;
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
    if (this.points) return;
    q[o] = nx; q[o + 1] = ny; q[o + 2] = nz; t[o] = t[o + 1] = t[o + 2] = c; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
  }
  /** Only what the material needs goes to the graphics card. */
  geometry(index: number[][], what: ('nor' | 'uv' | 'col')[] = ['nor', 'uv', 'col']) {
    const g = new THREE.BufferGeometry(), names = { pos: 'position', nor: 'normal', uv: 'uv', col: 'color' };
    for (const k of ['pos', ...what] as const) { const size = k === 'uv' ? 2 : 3; g.setAttribute(names[k], new THREE.BufferAttribute(this[k].slice(0, this.n * size), size)); }
    if (index.length) {
      const Index = this.n <= 65535 ? Uint16Array : Uint32Array, all = new Index(index.reduce((n, l) => n + l.length, 0));
      let at = 0; for (const l of index) { all.set(l, at); at += l.length; }
      g.setIndex(new THREE.BufferAttribute(all, 1));
    }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(170, 3, 0), 560);
    return g;
  }
}
/** The middle line of a branch, its thickness, and which way is its side. */
interface Limb { p: P3[]; r: number[]; side: P3 }
const long = (p: P3) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
const norm = (p: P3): P3 => { const l = long(p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
const less = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A bent line from a to b that sets out towards c. */
function bend(a: P3, c: P3, b: P3, n: number) {
  const line: P3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = (1 - t) ** 2, q = 2 * t * (1 - t), r = t * t; line.push([p * a[0] + q * c[0] + r * b[0], p * a[1] + q * c[1] + r * b[1], p * a[2] + q * c[2] + r * b[2]]); }
  return line;
}
/** Points of a ring round a limb with 3, 4 or 6 sides. */
const RING = [3, 4, 5, 6].map((n) => Array.from({ length: n + 1 }, (_, j) => [Math.cos(j / n * Math.PI * 2), Math.sin(j / n * Math.PI * 2)]));
/** The side and the upper side of a limb at one of its points. */
function frame({ p, side }: Limb, i: number): [side: P3, top: P3] {
  const d = norm(less(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)])), k = side[0] * d[0] + side[1] * d[1] + side[2] * d[2], s = norm([side[0] - d[0] * k, side[1] - d[1] * k, side[2] - d[2] * k]);
  return [s, cross(s, d)];
}

/** What all trees together are made of. */
interface Stuff { wood: Heap; twigs: Heap; bulbs: Heap; /** Triangles. */ bark: number[]; snow: number[]; grate: number[]; cards: number[]; /** One number for each bulb. */ phase: number[]; /** Ends of the twigs, where leaves grow in summer: tree, place, way out. */ tips: number[] }

function grow(seed: number, [X, Z, H, R, fork]: Tree, { wood: w, twigs, bulbs, bark, snow, grate, cards, phase, tips }: Stuff) {
  // On the side of the houses there is no room for more than this.
  let turn = 0; const r = (a = 0, b = 1) => a + (b - a) * hash(seed, turn++, 5), deep = Math.min(R, 2.35), tint = r(0.82, 1.12), r0 = 0.0118 * H + 0.0088 * R;
  /** The trunk splits near the ground. The crown begins higher all the same. */
  const low = fork < 1.4, base = low ? Math.max(1.6, H * 0.36) : fork, mid = base + (H - base) * 0.4;
  /** A point on the outside of the crown: compass direction and how steep. */
  const shell = (a: number, e: number, k = 1): P3 => { const c = Math.cos(e) * k, s = Math.sin(e) * k; return [Math.cos(a) * R * c, mid + s * (s > 0 ? H - mid : mid - base), Math.sin(a) * deep * c]; };
  /** pitch: metres that the wire climbs in one turn, 0 for no lights. On thin wood nobody sees the wire, so that has plain bark. */
  const tube = (l: Limb, n: number, pitch: number, from: number, wire = true) => {
    const base = w.n, at: number[] = [], frames = l.p.map((_, i) => frame(l, i)); let len = 0;
    l.p.forEach((p, i) => {
      const [s, t] = frames[i], k = l.r[i]; if (i) len += long(less(p, l.p[i - 1])); at.push(len);
      // Taper to one point where the painted twigs take over. Keep every
      // bend in the wood and every bulb along the wire.
      if (!k) {
        const b = w.n, [x,y,z] = norm(less(p,l.p[i-1]));
        w.put(X+p[0], p[1], Z+p[2], x,y,z, wire ? WIRED[0] : THIN[0], wire ? (from+len/pitch)/TURNS : len*1.4, tint);
        for (let j = b-n-1; j < b-1; j++) bark.push(j, j+1, b);
        return;
      }
      for (let j = 0; j <= n; j++) {
        const [c, q] = RING[n - 3][j], nx = t[0] * c + s[0] * q, ny = t[1] * c + s[1] * q, nz = t[2] * c + s[2] * q;
        w.put(X + p[0] + nx * k, p[1] + ny * k, Z + p[2] + nz * k, nx, ny, nz, wire ? WIRED[0] + (WIRED[1] - WIRED[0]) * (0.004 + 0.992 * j / n) : THIN[0] + (THIN[1] - THIN[0]) * (j / n), wire ? (from + len / pitch) / TURNS : len * 1.4, tint);
        if (i && j) { const b = base + i * (n + 1) + j; bark.push(b - n - 2, b - n - 1, b - 1, b - 1, b - n - 1, b); }
      }
    });
    if (!pitch) return;
    // The bulbs sit where the picture has the wire. Their order is such that the first few of them already lie evenly along all of it.
    const every = TURNS / BULBS, end = l.p.length - 1, shift = hash(seed, w.n, 9);
    for (let k = Math.ceil(from / every); ; k++) {
      const d = (k * every - from) * pitch; if (d > len) break;
      let i = 0; while (i < end - 1 && at[i + 1] < d) i++;
      const f = (d - at[i]) / (at[i + 1] - at[i]), p = mix(l.p[i], l.p[i + 1], f); if (p[1] < 0.4) continue;
      const s = mix(frames[i][0], frames[i + 1][0], f), t = mix(frames[i][1], frames[i + 1][1], f), a = k * every * Math.PI * 2, out = (l.r[i] + (l.r[i + 1] - l.r[i]) * f) * 0.95 + 0.009, c = Math.cos(a) * out, q = Math.sin(a) * out;
      bulbs.put(X + p[0] + t[0] * c + s[0] * q, p[1] + t[1] * c + s[1] * q, Z + p[2] + t[2] * c + s[2] * q, 0, 0, 0, 0, 0); phase.push(0.02 + 0.98 * ((shift + k * 0.61803) % 1));
    }
  };
  /** Fine twigs on a card. */
  const spray = (a: P3, b: P3, size: number) => {
    const d = norm(less(b, a)), s = norm(cross(d, [r(-1), r(-1), r(-1)])), k = r() < 0.5 ? 0 : 0.5, o = twigs.n, h = size * 0.5, n = norm([b[0], b[1] - mid, b[2]]), up = norm([n[0] * 0.5, 1, n[2] * 0.5]);
    for (const [u, v] of [[0, -1], [0, 1], [1, -1], [1, 1]]) twigs.put(X + a[0] + d[0] * u * size + s[0] * v * h, a[1] + d[1] * u * size + s[1] * v * h, Z + a[2] + d[2] * u * size + s[2] * v * h, up[0], up[1], up[2], k + 0.004 + u * 0.492, 0.5 + v * 0.496);
    cards.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); tips.push(seed, X + b[0], b[1], Z + b[2], n[0], n[1], n[2]);
  };
  /** A small cushion of snow. Its edge lies a little deeper than the ground, so that it runs out softly. It is flatter than the winter sun stands high, or one half of it would be black. */
  const cushion = (p: P3, wide: number, high: number, n: number, edge = 0) => {
    const o = w.n, a0 = r(0, 6), b0 = r(0, 6), c0 = r(0, 6);
    for (const [k, y, up, v] of [[1, edge, 0.97, 0.9], [0.55, 0.52, 0.97, 0.46]]) for (let j = 0; j < n; j++) {
      const a = a0 + (j / n) * 6.283, q = wide * k * (1 + 0.1 * Math.sin(a + b0) + 0.09 * Math.sin(a * 2 + c0) + 0.05 * Math.sin(a * 3 + b0 * 2)), c = Math.cos(a), s = Math.sin(a), h = Math.sqrt(1 - up * up);
      w.put(X + p[0] + c * q, p[1] + high * y, Z + p[2] + s * q, c * h, up, s * h, WHITE, v, 0.86);
    }
    w.put(X + p[0], p[1] + high, Z + p[2], 0, 1, 0, WHITE, 0.1, 0.86);
    for (let j = 0; j < n; j++) { const k = (j + 1) % n; snow.push(o + j, o + n + j, o + k, o + k, o + n + j, o + n + k, o + n + j, o + 2 * n, o + n + k); }
  };

  const small = R < 1.35, start = () => Math.floor(r(0, BULBS)) * TURNS / BULBS, lean: P3 = [r(-0.09, 0.09), 0, r(-0.07, 0.07)], top: P3 = [lean[0] * 1.6, fork, lean[2] * 1.6];
  tube(low ? { p: [[0, -0.3, 0], [lean[0] * 0.3, 0.2, lean[2] * 0.3], top, [top[0], fork + 0.16, top[2]]], r: [r0 * 1.6, r0 * 1.22, r0 * 1.1, r0 * 0.4], side: [0, 0, 1] }
    : { p: [[0, -0.3, 0], [lean[0] * 0.1, 0.16, lean[2] * 0.1], [lean[0], fork * 0.52, lean[2]], top], r: [r0 * 1.55, r0 * 1.14, r0 * 0.96, r0 * 0.8], side: [0, 0, 1] }, 6, 0.22, start());
  cushion([0, 0, 0], r(0.7, 0.86) + r0, r(0.15, 0.2), 12, -0.1);
  { const o = w.n, k = 0.62; for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) w.put(X + u * k, 0.05, Z + v * k, 0, 1, 0, u < 0 ? GRATE[0] : GRATE[1], v < 0 ? GRATE[2] : GRATE[3]); grate.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }

  // One shoot goes on upwards, or two to four steep stems where the trunk splits low. The other limbs leave them on the way up, one after the other around the
  // tree: the low ones reach out, the high ones reach up. Where a crown is much wider along the street than across it, those that point along it are the low ones.
  const stems = !low ? 1 : small ? 2 : R > 2.6 ? 4 : 3, many = small ? 4 : R > 3.4 ? 8 : low && stems > 3 ? 7 : 6, side = many - stems, a0 = r(0, 6.283), wide = Math.min(1, (R / deep - 1) * 1.3), leads: { line: P3[]; a: number; thick: number }[] = [];
  /** How thick a limb still is on its way out. */
  const slim = (t: number) => 1 - 0.74 * t ** 1.15;
  for (let i = 0; i < many; i++) {
    const lead = i < stems, n = i - stems, on = leads[n % stems], t = lead ? 0 : low ? r(0.24, 0.5) : 0.03 + 0.44 * n / Math.max(1, side - 1), s0 = n % 2 ? 1 : -1;
    const a = lead ? a0 + (i / stems) * 6.283 + r(-0.3, 0.3) : low ? on.a + s0 * r(0.45, 1.05) : a0 + n * 2.4 + r(-0.25, 0.25), e = lead ? (low ? r(0.8, 1.2) : 1.36) : THREE.MathUtils.lerp(low ? r(0.2, 0.62) : 0.16 + t * 1.9, 1.05 - 0.9 * Math.abs(Math.cos(a)), wide) + r(-0.1, 0.1);
    const goal = shell(a, e, r(0.88, 0.96)), from: P3 = !lead ? on.line[Math.round(t * 12)] : low ? [top[0] + Math.cos(a) * r0 * 0.42, fork - 0.12, top[2] + Math.sin(a) * r0 * 0.42] : top, go = less(goal, from), len = long(go), thick = lead ? r0 * (low ? 0.86 - stems * 0.07 : 0.76) : Math.min(on.thick * slim(t) * 0.84, r0 * r(0.52, 0.62));
    const c: P3 = lead && !low ? [from[0] - goal[0] * 0.3, from[1] + go[1] * 0.55, from[2] - goal[2] * 0.3] : [from[0] + go[0] * r(0.3, 0.44), from[1] + go[1] * r(0.6, 0.76) + 0.06, from[2] + go[2] * r(0.3, 0.44)];
    // No limb is straight.
    const w1 = r(0, 6), w2 = r(0, 6), w3 = r(0, 6), line = bend(from, c, goal, 12).map(([x, y, z], k): P3 => { const u = k / 12, q = len * 0.05 * Math.sin(u * Math.PI); return [x + q * Math.sin(u * 7 + w1), y + q * 0.6 * Math.sin(u * 8 + w2), z + q * Math.sin(u * 6.4 + w3)]; });
    if (lead) leads.push({ line, a, thick });
    const az = Math.atan2(goal[2], goal[0]);
    tube({ p: [0, 3, 6, 9, 12].map((k) => line[k]), r: [0, 0.25, 0.5, 0.75].map((u) => thick * slim(u)).concat(0), side: [-Math.sin(az), 0, Math.cos(az)] }, 3, lead && low ? 0.6 : r(0.95, 1.15), start());
    // A handful of snow stays in the lowest fork.
    if (i === stems && !small) cushion(low ? [top[0], fork + r0 * 0.6, top[2]] : [line[1][0], line[1][1] + thick * 0.5, line[1][2]], 0.09, 0.08, 4);
    spray(line[10], goal, 0.7 + R * 0.14);
    for (let j = lead ? 1 : 0; j < (many > 6 ? 3 : 4); j++) {
      const o = line[[4, 6, 8, 10][j]], s = (i + j) % 2 ? 1 : -1, b = shell(a + s * r(0.42, 0.85) * (lead && !low ? 2.2 : 1), Math.min(1.3, e + r(-0.46, 0.34) + (j - 1.5) * 0.12), r(0.88, 1.04)), end = mix(o, b, Math.min(1, (0.42 + 0.42 * Math.min(R, 3.4)) / long(less(b, o))));
      const d = Math.atan2(end[2] - o[2], end[0] - o[0]), q = thick * (0.54 - j * 0.08), knee: P3 = [o[0] + (end[0] - o[0]) * 0.55, o[1] + (end[1] - o[1]) * 0.36, o[2] + (end[2] - o[2]) * 0.55], twig = bend(o, knee, end, 2), l = 0.5 + 0.17 * Math.min(R, 3.4);
      tube({ p: twig, r: [q, q * 0.66, 0], side: [-Math.sin(d), 0, Math.cos(d)] }, 3, j < 2 ? r(1.9, 2.4) : 0, start(), false);
      // Where it ends the twigs go on, and more of them leave it to both sides.
      for (const [z, g, k] of [[end, d + s * 0.25, 1.1], [twig[1], d - s * r(0.6, 1), 1], [mix(twig[1], end, 0.5), d + s * r(0.7, 1.1), 0.9]] as [P3, number, number][]) { const m = l * k * r(0.85, 1.2); spray(z, [z[0] + Math.cos(g) * m * 0.62, z[1] + m * r(0.25, 0.65), z[2] + Math.sin(g) * m * 0.55], m); }
    }
  }
}

interface Part { g: THREE.BufferGeometry; from: number[] }
/** What the row keeps in mind: its meshes, how high each tree stands, and where one season's triangles end. */
interface Row {
  trunks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; haze: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; bulbs: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; crown?: THREE.Mesh;
  parts: Part[]; at: Float32Array; ground: Float32Array; step: Float32Array; known: Uint8Array; /** Lists of trees from the map that were looked through already. */ sifted: WeakSet<Float32Array>; seen: number; /** How high the points of the patches of light lie above the ground of the map. */ over: number[]; tips: number[]; snow: boolean; split: [snow: number, bark: number, grate: number]; clock: { value: number }; night: number; world?: World;
}

/**
 * Cards of twigs or leaves, drawn like the game's own (scene/props.ts): they never turn a dark side to you, and one seen from its edge
 * fades out instead of being a streak. Far away leaves do not get thinner. Twigs become a haze: with an edge like the leaves have, they would close up and look like dry
 * leaves. That haze gets denser with the distance, because by then the thin branches are narrower than a point of the screen; without it the trees are gone from the air. All twigs have one colour, or the empty black between them would mix in.
 */
function soft(m: THREE.MeshLambertMaterial, leaves: boolean) {
  if (leaves) m.defines = { LEAF: '' }; // the sun shines through them: see scene/light.ts
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nconst float vShade = ${leaves ? '.45' : '0.'};`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${leaves ? '' : 'diffuseColor.rgb = vec3(.05, .046, .05);'}
{ vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(${leaves ? '.1, .34' : '.01, .08'}, abs(dot(flat_, normalize(vViewPosition)))); vec2 px = fwidth(vMapUv) * vec2(${leaves ? 512 : 1024}., 512.); float far_ = log2(max(px.x, px.y)); ${leaves ? 'diffuseColor.a *= 1. + .32 * max(0., far_);' : 'diffuseColor.a = min(diffuseColor.a * (1. + .42 * max(0., far_ - 2.5)), max(diffuseColor.a, .8));'} }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => leaves ? 'lincoln leaves' : 'lincoln twigs';
  return clearView(m);
}

/** The patch of light from the roadway to the houses: metres behind the kerb (none: as far as it reaches), above the ground of the map, and how much of the light gets there. */
const RIDGE: [number | null, number, number][] = [[-0.55, 0.16, 0], [-0.15, 0.6, 0.8], [0.35, 0.6, 1], [0.85, STEP + 0.09, 1], [null, STEP + 0.05, 1]];

function row() {
  const n = ROW.length, all: Stuff = { wood: new Heap(n * 660), twigs: new Heap(n * 340), bulbs: new Heap(n * 260, true), bark: [], snow: [], grate: [], cards: [], phase: [], tips: [] }, flat = new Heap(n * 10), floor: number[] = [], over: number[] = [];
  const heaps = [all.wood, all.twigs, all.bulbs, flat], note = () => { for (const h of heaps) h.from.push(h.n); };
  ROW.forEach((tree, i) => {
    note(); grow(i, tree, all);
    // The patch of light lies on the pavement and over the ridge that the plough leaves at the kerb (worker/kerbs.ts), and ends where that comes down to the roadway.
    const [x, z, , R] = tree, s = Math.sign(z), k = 1.5 + R * 0.7, m = middle(x), d0 = Math.abs(z - m) - KERB, o = flat.n;
    RIDGE.forEach(([d, y, light], j) => {
      const at = d ?? d0 + k; over.push(y, y);
      for (const u of [-1, 1]) flat.put(x + u * k, y - STEP, m + s * (KERB + at), 0, 1, 0, (u + 1) / 2, 0.5 + 0.5 * (at - d0) / k, light);
      if (j) floor.push(...(s > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]).map((q) => o + j * 2 - 2 + q));
    });
  });
  note();
  const { map, glow } = barkPicture(true), clock = { value: 0 }, { snow, bark, grate } = all;
  // Snow first and the grates last, so that each season draws one piece of the list.
  const trunks = new THREE.Mesh(all.wood.geometry([snow, bark, grate]), new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0 }));
  trunks.castShadow = trunks.receiveShadow = true;
  // From afar lit bark between the lights would make one pale stick of them.
  trunks.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(1., .22, smoothstep(18., 80., length(vViewPosition)));'); };
  trunks.material.customProgramCacheKey = () => 'lincoln bark';
  clearView(trunks.material, true);
  trunks.geometry.setDrawRange(0, snow.length + bark.length);

  const fine = twigPicture(), haze = new THREE.Mesh(all.twigs.geometry([all.cards], ['nor', 'uv']), soft(new THREE.MeshLambertMaterial({ map: fine, alphaToCoverage: true, side: THREE.DoubleSide, emissive: 0xffc27a, emissiveMap: fine, emissiveIntensity: 0 }), false));
  haze.receiveShadow = true;

  const lamp = new THREE.PointsMaterial({ map: bulbPicture(), size: 0.17, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  lamp.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock;
    // Far away a bulb never gets smaller than two points of the picture, or it would flicker. So there are fewer and fewer of them, with the dark between them,
    // and those that stay are as bright in the middle as one nearby, and a little more yellow.
    // Points need the same camera position as the bark or bright bulbs hang in mid-air.
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float phase; varying float vLit, vFar; varying vec3 vViewPosition; uniform float uClock;')
      .replace('#include <logdepthbuf_vertex>', `vViewPosition = -mvPosition.xyz;
        float px_ = gl_PointSize; gl_PointSize = max(px_, 2.); vFar = 1. - smoothstep(1.6, 4.5, px_);
        float on_ = smoothstep(phase * .8, phase, clamp(pow(px_ / 1.9, 1.35), .075, 1.));
        vLit = on_ * pow(min(1., px_ / 2.), .72) * pow(4. / clamp(px_, 2., 4.), 1.6) * (1. + .09 * sin(uClock * (.7 + fract(phase * 57.) * 1.9) + phase * 400.));
        if (on_ < .01) gl_Position = vec4(2., 2., 2., 1.);\n#include <logdepthbuf_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit, vFar; varying vec3 vViewPosition;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor *= vLit; diffuseColor.rgb *= mix(vec3(1.), vec3(1.04, .76, .46), vFar);');
  };
  lamp.customProgramCacheKey = () => 'lincoln bulbs';
  const bulbs = new THREE.Points(all.bulbs.geometry([], []), clearView(lamp, true)); bulbs.renderOrder = 3;
  bulbs.geometry.setAttribute('phase', new THREE.BufferAttribute(new Float32Array(all.phase), 1));

  const pool = new THREE.Mesh(flat.geometry([floor], ['uv', 'col']), new THREE.MeshBasicMaterial({ map: patchPicture(), color: 0, vertexColors: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  // After all ground (world.ts goes up to 8) and before the trunks, or it would end on them in a hard line.
  pool.renderOrder = 9; trunks.renderOrder = 10; pool.visible = false;
  // The ridge of the plough is never the same. So the light also falls on what lies up to half a metre before the patch; with more it would colour the feet of people.
  pool.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q_ = projectionMatrix * vec4(mvPosition.xyz * (1. - min(.2, .5 / length(mvPosition.xyz))), 1.); gl_Position.z = q_.z / q_.w * gl_Position.w; }'); };
  pool.material.customProgramCacheKey = () => 'lincoln patch';
  for (const m of [haze, pool, bulbs]) m.material.userData.frosted = true;

  const o = group(trunks, haze, bulbs, pool);
  o.userData.row = { trunks, haze, bulbs, pool, parts: [trunks, haze, bulbs, pool].map((m, i) => ({ g: m.geometry, from: heaps[i].from })), at: new Float32Array(n), ground: new Float32Array(n), step: new Float32Array(n).fill(STEP), known: new Uint8Array(n), sifted: new WeakSet(), seen: -1, over, tips: all.tips, snow: true, split: [snow.length, bark.length, grate.length], clock, night: -1 } satisfies Row;
  return o;
}

/** Moves one tree up or down. */
function lift(s: Row, i: number, y: number) {
  const by = y - s.at[i]; if (Math.abs(by) < 0.01) return;
  s.at[i] = y;
  for (const { g, from } of s.parts) {
    const p = g.attributes.position as THREE.BufferAttribute, a = p.array; for (let k = from[i]; k < from[i + 1]; k++) a[k * 3 + 1] += by;
    p.needsUpdate = true;
  }
}

/** The same trees without wire and bulbs, under a light green crown, or back again. */
function dress(o: THREE.Object3D, s: Row, snow: boolean) {
  const [a, b, c] = s.split, m = s.trunks.material;
  s.snow = snow; s.trunks.geometry.setDrawRange(snow ? 0 : a, snow ? a + b : b + c);
  s.haze.visible = s.bulbs.visible = snow; s.pool.visible = false; s.night = -1; m.emissiveIntensity = 0;
  m.map?.dispose(); m.emissiveMap?.dispose(); const { map, glow } = barkPicture(snow); m.map = map; m.emissiveMap = glow;
  if (s.crown) s.crown.visible = !snow;
  if (snow || s.crown) return;
  const n = s.tips.length / 7, h = new Heap(n * 8), index: number[] = []; let tree = -1;
  for (let i = 0; i < n; i++) {
    const [k, x, y, z, nx, ny, nz] = s.tips.slice(i * 7, i * 7 + 7), R = ROW[k][3]; while (tree < k) { h.from.push(h.n); tree++; }
    // A bunch for each twig, and for some another one farther in and in the shade.
    for (const q of i % 5 ? [0] : [0, 1]) {
      const size = (0.5 + R * 0.13) * (0.85 + 0.4 * hash(i, q, 31)), e = new THREE.Euler(hash(i, q, 32) * 6.283, hash(i, q, 33) * 6.283, 0), u = new THREE.Vector3(size, 0, 0).applyEuler(e), v = new THREE.Vector3(0, size, 0).applyEuler(e), f = q * 0.25 * R, light = (q ? 0.62 : 0.94) + 0.12 * hash(i, q, 34), base = h.n;
      // Light goes round the whole crown without a step from one card to the next.
      for (const [c, d] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const a = u.x * c + v.x * d, b = u.y * c + v.y * d, e = u.z * c + v.z * d;
        h.put(x - nx * f + a, y + s.at[k] - ny * f * 0.8 + b, z - nz * f + e, ...norm([nx + a / R, ny + b / R + 0.4, nz + e / R]), (c + 1) / 2, (d + 1) / 2, light);
      }
      index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  h.from.push(h.n);
  const crown = s.crown = new THREE.Mesh(h.geometry([index]), soft(new THREE.MeshLambertMaterial({ map: leafPicture(), vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide }), true));
  crown.castShadow = crown.receiveShadow = true; s.parts.push({ g: crown.geometry, from: h.from }); o.add(crown);
}

/**
 * What the map put at the kerb by chance gives way to the real row: its own street trees, which would stand dark among the lit ones, and whatever
 * touches a trunk, like a bicycle stand. Says whether there was anything.
 */
function makeRoom(o: THREE.Object3D, s: Row, world: World): boolean {
  const { x, z } = o.position; let found = false;
  for (const { data: d } of world.tiles.values()) {
    if (d.lod || s.sifted.has(d.trees)) continue;
    const { trees, things, posts, forms } = d, gone: [x: number, z: number, near: number, high: number][] = [];
    /** Where the entries begin that may stay. off gets their place along and across the street. */
    const sift = (a: Float32Array, n: number, off: (i: number, u: number, v: number) => boolean) => {
      const keep: number[] = [];
      for (let i = 0; i < a.length; i += n) { const X = a[i] - x, Z = a[i + 2] - z, u = 0.788 * X + 0.616 * Z, v = 0.788 * Z - 0.616 * X; if (!(u > -346 && u < 684 && Math.abs(v) < 14 && off(i, u, v))) keep.push(i); }
      return keep;
    };
    const pick = (a: Float32Array, n: number, keep: number[]) => { const b = new Float32Array(keep.length * n); keep.forEach((i, k) => b.set(a.subarray(i, i + n), k * n)); return b; };
    const wood = sift(trees, 6, (i, _, v) => { if (Math.abs(v) > ROOM) return false; gone.push([trees[i], trees[i + 2], 0.05, 9]); return true; });
    const rest = sift(things, 6, (i, u, v) => {
      // Stands and benches are long and lie along the kerb, the others are round.
      const kind = things[i + 4], long = LONG[kind] ?? 0, high = Object.values(THING).find((t) => t.id === kind)?.h ?? 1;
      if (!ROW.some(([a, b]) => Math.abs(b - v) < 0.75 && Math.abs(a - u) < 0.55 + long)) return false;
      gone.push([things[i], things[i + 2], long + 0.1, high]); return true;
    });
    if (gone.length) {
      found = true;
      if (forms) d.forms = pick(forms, 4, wood.map((i) => (i / 6) * 4));
      d.trees = pick(trees, 6, wood); d.things = pick(things, 6, rest);
      // Without height a post stands in nobody's way.
      for (let i = 0; i < posts.length; i += 4) if (gone.some(([X, Z, near, high]) => Math.abs(posts[i + 3] - high) < 0.01 && Math.hypot(posts[i] - X, posts[i + 1] - Z) < near)) posts[i + 3] = 0;
    }
    s.sifted.add(d.trees);
  }
  return found;
}

/** From metres along and across the street to metres of the world. */
const out = (o: THREE.Object3D, x: number, z: number): [number, number] => [o.position.x + 0.788 * x - 0.616 * z, o.position.z + 0.616 * x + 0.788 * z];

export default [
  {
    name: 'Lincoln Avenue tree lights', lat: 40.486779, lon: -106.835722, look: 38, build: row,
    fit(o, land) {
      const s = o.userData.row as Row;
      ROW.forEach(([x, z], i) => {
        const y = land(...out(o, x, z));
        // Without ground there is no tree yet.
        if (y === null) { if (!s.known[i]) lift(s, i, -300); } else { s.known[i] = 1; s.ground[i] = y - o.position.y; lift(s, i, s.ground[i] + s.step[i]); }
      });
      // The patches of light lie flat on a street that climbs a little.
      const p = s.pool.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) if (s.known[Math.floor(k / (RIDGE.length * 2))]) { const y = land(...out(o, p.getX(k), p.getZ(k))); if (y !== null) p.setY(k, y - o.position.y + s.over[k]); }
      p.needsUpdate = true;
    },
    visit(o, _time, _night, _x, _z, world) {
      const s = o.userData.row as Row;
      if (s.seen !== world.version || s.world !== world) {
        // Whoever draws the trees of the map looks at the version.
        if (makeRoom(o, s, world)) world.version++;
        s.seen = world.version;
        // The street knows how high its pavement is.
        ROW.forEach(([x, z], i) => { const up = s.known[i] ? world.rise(...out(o, x, z)) : 0; if (up) { s.step[i] = up - 0.02; lift(s, i, s.ground[i] + s.step[i]); } });
      }
      if (s.world === world) return false;
      s.world = world;
      if (!!world.region.snow !== s.snow) dress(o, s, !!world.region.snow);
      // Nobody rides or walks through a trunk. Those within forty metres share one group.
      const all = new Map<number, World['bystanders'][number]>();
      for (const [x, z, H, R] of ROW) {
        const k = Math.floor(x / 40); let g = all.get(k);
        if (!g) { const [a, b] = out(o, k * 40 + 20, 0); g = { x: a, z: b, bodies: [] }; all.set(k, g); world.bystanders.push(g); }
        g.bodies.push(...out(o, x, z), 0.0118 * H + 0.0088 * R + 0.05);
      }
      return false;
    },
    move(o, time, night) {
      const s = o.userData.row as Row; if (!s.snow) return;
      s.clock.value = time; if (s.night === night) return;
      s.night = night; const lit = night * GLOW;
      // By day the bulbs are dull glass.
      s.bulbs.material.color.setRGB(0.2 + 10 * lit, 0.18 + 6.5 * lit, 0.15 + 3.1 * lit);
      s.trunks.material.emissiveIntensity = 0.7 * lit; s.haze.material.emissiveIntensity = 0.045 * lit;
      s.pool.visible = night > 0.01; s.pool.material.color.setRGB(0.075 * lit, 0.0375 * lit, 0.0112 * lit);
    },
  },
] satisfies Landmark[];
