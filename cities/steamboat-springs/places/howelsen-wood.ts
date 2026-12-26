import * as THREE from 'three';
import { ROOM, world } from '../../../src/scene/materials';
import type { Landmark } from '../../../src/landmarks';
import { hash } from '../../../src/landmarks/outdoors';
import type { P2, P3 } from '../../../src/landmarks/kit';

// The dark wood around the ski jumps on Howelsen Hill. Edges from the USGS
// aerial, in metres east and south of the take-off of the largest jump.
const BELT: P2[] = [
  [-119, -190], [-96, -184], [-62, -186], [-30, -182], [-12, -171], [-11, -142], [-15, -117], [-14, -95], [-15, -76],
  [-10, -61], [-9, -44], [-13, -24], [-12, -5], [-18, 11], [-26, 35], [-41, 52], [-57, 60], [-64, 41], [-66, 12],
  [-73, -8], [-78, -28], [-89, -52], [-89, -88], [-93, -114], [-103, -141], [-115, -157],
];
const BLOCK: P2[] = [
  [-43, 66], [-14, 48], [-2, 42], [10, 38], [23, 34], [42, 30], [55, 25], [64, 19], [69, 20], [60, 36], [47, 46],
  [49, 57], [34, 74], [33, 88], [20, 100], [18, 116], [5, 130], [6, 142], [-6, 156], [-13, 176], [-15, 187], [-20, 181], [-31, 151], [-46, 125], [-55, 113], [-50, 100], [-51, 82],
];
// The belt goes on to the north, thinner and thinner, and ends among the older stands there.
const NORTH: P2[] = [[-117, -172], [-62, -172], [-47, -205], [-52, -222], [-70, -235], [-74, -262], [-70, -285], [-92, -312], [-112, -305], [-118, -270], [-120, -230]];
// Lower and more open growth between the trails behind the crest.
const SCRUB: P2[] = [[-137, -52], [-100, -48], [-82, -14], [-77, 14], [-76, 78], [-62, 128], [-72, 160], [-112, 158], [-124, 70]];
// Where bare aspens stand at the foot of the belt and beside the learners' slope.
const ASPENS: [number, number, number, number][] = [
  [-6, -158, 7, 7], [-22, -192, 11, 7], [-56, -194, 12, 6], [-3, -116, 5, 5], [17, -181, 8, 5], [46, -147, 8, 6], [-91, -70, 6, 5], [-84, 30, 5, 9], [-106, 100, 8, 7],
];
// Take-off, direction of flight, length of the in-run with its start house and room for a crown behind it, size of the hill.
const JUMPS = [[0, 0, 39, 89, 100], [2, -29, 39, 69, 75], [3, -63, 40, 45, 45], [8, -81, 41, 32.5, 30], [7, -95, 43, 24.5, 20], [3, -107, 43, 14, 8]];
// Half a width, then the points of the mapped paths and pistes that cross the wood, true to about a metre. The first is the Poma with its clear strip.
const CUTS: [number, ...P2[]][] = [
  [18.8, [156, -108], [-24, 232]],
  [6, [75, -173], [-9, -94]],
  [4, [-33, 202], [-33, 180], [-36, 167], [-53, 119], [-66, 96], [-70, 80], [-69, 53], [-75, 6], [-100, -54], [-97, -99], [-100, -140], [-104, -154], [-112, -166], [-129, -185]],
  [5.6, [-124, -184], [-119, -188], [-93, -180], [-80, -177], [-24, -176], [-3, -179], [12, -187], [60, -201]],
  [4, [-9, -94], [-12, -105], [-10, -152], [-7, -173], [-3, -179]],
  [2.6, [66, -202], [58, -193], [56, -178], [53, -171], [55, -162], [54, -157], [52, -156], [46, -159], [35, -160], [26, -165], [23, -165], [21, -161], [23, -159], [32, -154], [37, -150], [39, -147], [38, -143], [25, -143], [11, -150], [5, -151], [3, -147], [5, -143], [19, -133], [21, -131], [22, -127], [18, -126], [10, -126], [2, -129], [-3, -128], [-3, -124], [6, -117], [7, -113], [5, -112], [-5, -116], [-15, -116], [-18, -119], [-36, -143], [-52, -156], [-58, -164], [-75, -194], [-89, -229], [-94, -238], [-99, -249], [-101, -257], [-102, -279], [-105, -288], [-113, -296], [-116, -304], [-126, -314]],
  [2.4, [-95, 202], [-94, 178], [-97, 176], [-100, 178], [-102, 187], [-105, 188], [-106, 187], [-103, 162], [-105, 140], [-105, 127], [-103, 96], [-100, 74], [-101, 69], [-103, 68], [-111, 79], [-114, 86], [-118, 86], [-120, 82], [-118, 74], [-119, 64], [-117, 57], [-118, 49], [-114, 38], [-115, 35], [-117, 34], [-119, 35], [-121, 38], [-120, 41], [-122, 43], [-125, 43], [-126, 40], [-126, 37], [-122, 26], [-116, -23], [-112, -30], [-113, -35], [-115, -36], [-118, -34], [-123, -19], [-125, -16], [-129, -18], [-130, -26], [-124, -36], [-124, -58], [-121, -63], [-121, -77], [-117, -86], [-116, -94], [-118, -98], [-120, -98], [-123, -97], [-129, -84], [-133, -84]],
  [2.4, [-88, 204], [-98, 142], [-99, 31], [-95, 2], [-100, 3], [-105, 18], [-109, 19], [-112, 11], [-110, -7], [-101, -43], [-102, -58], [-89, -71], [-89, -77], [-94, -83], [-93, -89], [-105, -105], [-105, -121], [-108, -124], [-119, -130], [-120, -133], [-119, -136], [-116, -138], [-106, -137], [-104, -139], [-104, -141], [-115, -159], [-113, -167], [-127, -182]],
];

/** How far a point is from a stretch between two others, squared. */
function away(x: number, z: number, p: P2, q: P2) {
  const u = q[0] - p[0], v = q[1] - p[1], a = x - p[0], b = z - p[1], t = Math.min(1, Math.max(0, (a * u + b * v) / (u * u + v * v))), c = a - u * t, d = b - v * t;
  return c * c + d * d;
}
/** How far inside an outline a point lies, in metres. Below zero it is outside. */
function depth(ring: P2[], x: number, z: number) {
  let near = 1e9, inside = false;
  for (let i = 0, p = ring[ring.length - 1]; i < ring.length; i++) {
    const q = ring[i];
    near = Math.min(near, away(x, z, p, q));
    if (p[1] > z !== q[1] > z && x < p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0])) inside = !inside;
    p = q;
  }
  return inside ? Math.sqrt(near) : -Math.sqrt(near);
}
const FLIGHT = JUMPS.map(([x, z, look, back, size]) => ({ x, z, s: Math.sin((look * Math.PI) / 180), c: Math.cos((look * Math.PI) / 180), back, long: size * 1.3, run: size > 50 ? 6.2 : 5.6 }));
const LINES = CUTS.map(([w, ...p]) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), pad = w + 12; return { w, p, box: [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad] }; });
/** How far it is to the next jump, lift or path that has to stay open. More than a dozen metres count as far. */
function room(x: number, z: number) {
  let r = 12;
  for (const { w, p, box } of LINES) {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) continue;
    let near = 1e9;
    for (let i = 1; i < p.length; i++) near = Math.min(near, away(x, z, p[i - 1], p[i]));
    r = Math.min(r, Math.sqrt(near) - w);
  }
  for (const j of FLIGHT) {
    const u = (x - j.x) * j.s - (z - j.z) * j.c, v = Math.abs((x - j.x) * j.c + (z - j.z) * j.s), beyond = Math.max(-u - j.back, u - j.long, 0);
    const side = v - j.run - (u > 0 ? 2 + Math.min(u, j.long) * .1 : 0);
    r = Math.min(r, beyond ? Math.sqrt(beyond * beyond + Math.max(0, side) ** 2) : side);
  }
  return r;
}
/** Slow changes over the hill between 0 and 1: stands of taller and of younger trees. */
function drift(x: number, z: number, wide: number, k: number) {
  const a = x / wide, b = z / wide, i = Math.floor(a), j = Math.floor(b), s = (t: number) => t * t * (3 - 2 * t), u = s(a - i), v = s(b - j);
  const at = (m: number, n: number) => hash(i + m, j + n, k);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

/** x, z, height, half the width of the crown. */
type Tree = [number, number, number, number];
/** The same trees every time: a loose grid, thinned towards its edges. */
function planted() {
  const all: (Tree & { front?: number })[] = [], aspens: Tree[] = [], cell = new Map<number, Tree[]>(), key = (x: number, z: number) => Math.floor(x / 8) * 999 + Math.floor(z / 8);
  const put = (t: Tree) => { all.push(t); const k = key(t[0], t[1]), c = cell.get(k); if (c) c.push(t); else cell.set(k, [t]); };
  const pitch = 4.85;
  for (let j = -74; j < 46; j++) for (let i = -28; i < 18; i++) {
    const x = (i + (j % 2 ? .5 : 0) + (hash(i, j, 1) - .5) * .62) * pitch, z = (j + (hash(i, j, 2) - .5) * .66) * pitch * .866;
    const wood = Math.max(z > -192 && z < 62 ? depth(BELT, x, z) : -1, x > -57 && z > 0 ? depth(BLOCK, x, z) : -1, z < -170 ? depth(NORTH, x, z) : -1), low = wood < 0 && x < -61 && z > -53 && depth(SCRUB, x, z) > 0;
    if (wood < 0 && !low) continue;
    // Bays and noses of a few metres, so that no edge runs straight.
    const d = Math.min(low ? 9 : wood - 5 * drift(x, z, 8, 6) ** 2, room(x, z) - (low ? .8 : 0));
    if (d < 0 || hash(i, j, 3) > (low ? .28 : (.5 + d * .16) * (z < -186 ? .66 + (z + 186) * .0026 : 1))) continue;
    const tall = drift(x, z, 24, 5), edge = Math.min(1, d / 11), h = low ? 4 + 7 * hash(i, j, 4) : 12 + 9 * tall * (.55 + .45 * edge) + 5.5 * (hash(i, j, 4) - .25);
    put([x, z, Math.min(24, Math.max(low ? 4 : 10, h)), 0]);
  }
  // Young firs in the light before the edges.
  for (const [ring, k] of [[BELT, 11], [BLOCK, 12]] as const) for (let i = 0; i < 150; i++) {
    const at = hash(i, k) * ring.length, a = ring[Math.floor(at)], b = ring[(Math.floor(at) + 1) % ring.length], t = at % 1;
    const x = a[0] + (b[0] - a[0]) * t + (hash(i, k, 1) - .5) * 15, z = a[1] + (b[1] - a[1]) * t + (hash(i, k, 2) - .5) * 15, d = depth(ring, x, z);
    if (d < 1 && d > -7 && z > -190 && room(x, z) > .6) put([x, z, 2.4 + 4.6 * hash(i, k, 3) ** 1.5, 0]);
  }
  for (const t of all) t[3] = t[2] * (.125 + .045 * hash(t[0] * 10, t[1] * 10)) + .5;
  // Nothing between a tree and the town: these are seen first, and from close by.
  const ahead = (t: Tree) => {
    let n = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const o of cell.get(key(t[0] + a * 8, t[1] + b * 8)) ?? []) {
      const u = (o[0] - t[0]) * .629 - (o[1] - t[1]) * .777, v = Math.abs((o[0] - t[0]) * .777 + (o[1] - t[1]) * .629);
      if (o[2] > 8 && u > 1 && u < 12 && v < 2.6) n++;
    }
    return n;
  };
  for (const t of all) if (t[2] > 8 && t[0] > -80) t.front = ahead(t) * 1000 + Math.hypot(t[0] - 30, t[1] + 50);
  const front = all.filter((t) => t.front !== undefined).sort((a, b) => a.front! - b.front!).slice(0, 120), first = new Set<Tree>(front);
  ASPENS.forEach(([x, z, u, v], k) => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + k, r = Math.sqrt((i + .4) / 9), t: Tree = [x + Math.cos(a) * r * u, z + Math.sin(a) * r * v, 8 + 6.5 * hash(i, k, 21), 0];
      t[3] = t[2] * .19;
      if (room(t[0], t[1]) > .4) aspens.push(t);
    }
  });
  return { front, rest: all.filter((t) => !first.has(t)), aspens };
}

const COLUMN = 160 / 1024;
/** A fir: upright pictures of a whole tree, skirts of boughs that give it body from every side, and a dark core. near: more of each, and a round stem. */
function crown(near: boolean) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [], cards = near ? 4 : 3, sides = near ? 6 : 5;
  const tri = (p: P3[], n: P3[], t: P2[], s: number[]) => { p.forEach((q, i) => { pos.push(...q); nor.push(...n[i]); uv.push(...t[i]); shade.push(s[i]); }); };
  for (let k = 0; k < cards; k++) {
    const a = (k * Math.PI) / cards, c = Math.cos(a), s = Math.sin(a);
    const at = [[-1, -.04], [1, -.04], [1, 1], [-1, 1]].map(([x, y]) => ({ p: [c * x, y, s * x] as P3, n: [c * x * .9, .85, s * x * .9] as P3, t: [(k + .5 + x * .47) * COLUMN, (y + .04) / 1.04] as P2, s: y > 0 ? .9 : .64 }));
    for (const q of [[0, 1, 2], [0, 2, 3]]) tri(q.map((i) => at[i].p), q.map((i) => at[i].n), q.map((i) => at[i].t), q.map((i) => at[i].s));
  }
  (near ? [[.27, .9], [.36, .98], [.46, .9], [.56, .8], [.66, .68], [.77, .52], [.89, .34]] : [[.4, .98], [.58, .8], [.75, .56], [.91, .32]]).forEach(([y, r], k) => {
    for (let i = 0; i < sides; i++) {
      // Close by no whorl is even: boughs of one ring differ in length and in how far they hang.
      const own = near ? .8 + .4 * hash(i, k, 71) : 1, a = (i / sides + k * .13) * Math.PI * 2, b = a + (Math.PI * 2) / sides, w = r * own, low = y - .21 * w - .02 - (near ? .03 * hash(i, k, 72) : 0), left = 800 / 1024 + .01, half = (k + (near ? i : 0)) % 2 ? .4 : 0;
      tri([[0, y, 0], [Math.cos(b) * w, low, Math.sin(b) * w], [Math.cos(a) * w, low, Math.sin(a) * w]], [[0, 1, 0], [Math.cos(b) * .8, .85, Math.sin(b) * .8], [Math.cos(a) * .8, .85, Math.sin(a) * .8]],
        [[left + .1, .98 - half], [left + .2, .6 - half], [left, .6 - half]], [.52 + y * .2, .64 + y * .3, .64 + y * .3]);
    }
  });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, b = a + Math.PI / 2, p = (w: number, v: number, y: number): P3 => [Math.cos(w) * v, y, Math.sin(w) * v], up: P3[] = [[0, 1, 0], [Math.cos(b), .5, Math.sin(b)], [Math.cos(a), .5, Math.sin(a)]];
    tri([[0, .86, 0], p(b, .19, .15), p(a, .19, .15)], up, [[.835, .16], [.878, .02], [.79, .02]], [.6, .56, .56]);
    if (near) for (const q of [[p(a, .07, -.04), p(a, .05, .3), p(b, .05, .3)], [p(a, .07, -.04), p(b, .05, .3), p(b, .07, -.04)]]) tri(q, [up[2], up[2], up[1]], [[.93, .02], [.95, .15], [.97, .15]], [.6, .3, .3]);
  }
  return shaped(pos, nor, uv, shade);
}
function shaped(pos: number[], nor: number[], uv: number[], shade: number[]) {
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['shade', shade, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  return g;
}
function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'), map = new THREE.CanvasTexture(c);
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.lineCap = 'round'; draw(g);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}
const green = (k: number, warm: number) => `rgb(${25 + k * 37 + warm * 7},${40 + k * 58},${40 + k * 38 - warm * 6})`;
const white = (k: number) => `rgb(${204 + k * 30},${218 + k * 22},${238 + k * 10})`;

/** Five whole trees side by side, each with its own gaps, then two fans of boughs, a dark patch and one of bark. In winter snow lies along the top of each bough, and the green hangs out below it. */
function boughs(snow: boolean) {
  return painted(1024, 512, (g) => {
    const stroke = (x: number, y: number, u: number, v: number, w: number, colour: string) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); };
    for (let n = 0; n < 5; n++) {
      const r = (i: number, k = 0) => hash(i, n + 31, k), mid = n * 160 + 80, bare = .07 + r(1) * .1, lean = (r(2) - .5) * 10, at = (y: number) => mid + lean * y + Math.sin(y * 9 + n) * 1.8;
      g.fillStyle = '#382e29'; g.beginPath(); g.moveTo(mid - 4.5, 512); g.lineTo(at(.95), 26); g.lineTo(mid + 4.5, 512); g.fill();
      for (let i = 0; i < 4; i++) { const y = bare - .012 + r(i, 3) * .05, s = i % 2 ? 1 : -1; stroke(at(y), 512 - y * 492, at(y) + s * (11 + r(i, 4) * 20), 517 - y * 492, 2.8, '#4b413a'); }
      for (let i = 0; i < 92; i++) {
        const t = (i + r(i, 5)) / 92, y = bare + (.985 - bare) * t ** .95, s = (i + (r(i, 6) < .25 ? 1 : 0)) % 2 ? 1 : -1;
        // Some whorls are short or gone, others stick out: no two crowns end alike.
        const full = Math.min(1, .62 + t * 1.7) * (1 - t ** 1.7) ** .8 + .05, whorl = .5 + .62 * r(Math.floor(i / 4), 7), long = 63 * Math.min(1, full * whorl * (.62 + r(i, 8) * .62));
        const x0 = at(y), y0 = 506 - y * 492, sag = long * (.34 - .42 * t + r(i, 9) * .2), k = .05 + .36 * t + r(i, 10) * .2, warm = r(i, 11), many = 3 + Math.round(long / 7);
        // The bough, the twigs that hang from it, and light along its upper side.
        for (let q = 0; q < many; q++) {
          const e = (q + r(i * 9 + q, 12)) / many, x = x0 + s * long * e, top = y0 + sag * e * e, hang = (5 + long * .2) * (.5 + r(i * 9 + q, 13)) * (1.15 - e * .6);
          stroke(x, top, x + s * hang * (.25 + e * .5), top + hang, 4.4 - e * 1.6, green(k * (.35 + e * .6), warm));
          stroke(x, top - 1.5, x + s * long / many * .9, top + sag * (2 * e / many) + 1, 2.4, green(k + .17 + e * .36, warm));
        }
        // Low boughs lie in the lee of the others and carry less. Here and there a load has slid off.
        if (snow && r(i, 14) < .5 + t * .45) for (let q = 0; q < many; q++) {
          const e = (q + .15) / many, f = (q + .95) / many, heap = r(i * 9 + q, 15);
          if (heap > .2 && e < .93) stroke(x0 + s * long * e, y0 + sag * e * e - 2.6, x0 + s * long * f, y0 + sag * f * f - 2.4, 1.8 + 2.6 * heap * (1 - e * .5), white(r(i * 9 + q, 16)));
        }
      }
    }
    for (let n = 0; n < 2; n++) {
      // Seen from above: seven boughs from the stem, feathered, with air between their ends.
      const x = 912.6, y = 10 + n * 205;
      g.fillStyle = green(.02, 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 54, y + 88); g.lineTo(x, y + 70 + n * 14); g.lineTo(x + 54, y + 88); g.fill();
      for (let i = 0; i < 7; i++) {
        const a = -.53 + (i + .2 + hash(i, n, 41) * .6) / 7 * 1.06, l = 132 + 60 * hash(i, n, 42), u = Math.sin(a), v = Math.cos(a), warm = hash(i, n, 44);
        const twigs = (wide: number, share: number, colour: (k: number, s: number, q: number) => string, laden = 0) => {
          for (let q = 0; q < 26; q++) {
            const e = (q + .5) / 26, w = (5 + 25 * Math.min(1, e * 2.2) * (1 - e) ** .6) * (.6 + hash(i, q, 43 + n) * .7) * share, k = .02 + e * .38 + hash(q, i, 45) * .16;
            for (const s of [-1, 1]) if (!laden || (e > .1 && e < .86 && hash(i * 26 + q, s, 46 + n) < laden)) stroke(x + u * l * e, y + v * l * e, x + u * (l * e + w * .8) + s * v * w * .62, y + v * (l * e + w * .8) - s * u * w * .62, wide * (laden ? .7 + hash(q, i * s, 47) * .7 : 1), colour(k, s, q));
          }
        };
        twigs(3.2, 1, (k, s) => green(k + (s > 0 ? .06 : 0), warm));
        // A bough carries its load where the twigs spread, and their ends stay green. No two carry the same.
        if (snow) twigs(4.4, .56, (_, s, q) => white(hash(q, i * s, 49)), .16 + .62 * hash(i, n, 50));
      }
    }
    g.fillStyle = '#17211f'; g.fillRect(800, 424, 112, 88);
    // Seen between the outer boughs: the undersides of others, row upon row.
    for (let i = 0; i < 240; i++) { const x = 804 + hash(i, 81) * 104, y = 426 + i * .35, s = hash(i, 82) < .5 ? -1 : 1; stroke(x, y, x + s * (3 + 7 * hash(i, 83)), y + 2.4, 1.7, green(.5 * hash(i, 84), hash(i, 85))); }
    g.fillStyle = '#54463c'; g.fillRect(912, 424, 112, 88);
  });
}
/** Three aspens: chalky stems with dark scars and fine twigs that all reach up. */
function aspen(summer: boolean) {
  return painted(512, 512, (g) => {
    for (let n = 0; n < 3; n++) {
      const r = (i: number, k = 0) => hash(i, n + 51, k), mid = n * 170 + 85, lean = (r(1) - .5) * 26, at = (y: number) => mid + lean * y + Math.sin(y * 5 + n * 2) * 4;
      const twig = (x: number, y: number, a: number, l: number, w: number, k: number) => {
        const u = x + Math.sin(a) * l, v = y - Math.cos(a) * l;
        g.strokeStyle = w > 2 ? '#a19a8e' : '#80766c'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(a) * l * .6, y - Math.cos(a) * l * .4, u, v); g.stroke();
        if (w > 1.1) for (let q = 0; q < 4; q++) twig(x + (u - x) * (.35 + q * .2), y + (v - y) * (.35 + q * .2), a * .75 + (q % 2 ? .42 : -.42) + (hash(k, q, n) - .5) * .3, l * (.52 - q * .06), w * .55, k * 5 + q);
        else if (summer) for (let c = 0; c < 4; c++) {
          // Many small leaves, the dark ones behind.
          g.fillStyle = `rgb(${66 + c * 26 + n * 4},${98 + c * 25},${52 + c * 15})`; g.beginPath();
          for (let q = 0; q < 6; q++) { const o = hash(k, q * 4 + c, 62) * 6.283, d = (7 + v * .03) * Math.sqrt(hash(k, q * 4 + c, 63)), x = u + Math.cos(o) * d, y = Math.max(5, v + Math.sin(o) * d); g.moveTo(x + 2.1, y); g.ellipse(x, y, 2.1, 1.7, o, 0, 6.3); }
          g.fill();
        }
      };
      for (let i = 0; i < 40; i++) { const y = i / 40; g.strokeStyle = i % 3 ? '#bcb8ae' : '#aaa59b'; g.lineWidth = 7 * (1 - y) + 1.4; g.beginPath(); g.moveTo(at(y), 512 - y * 494); g.lineTo(at(y + .03), 512 - (y + .03) * 494); g.stroke(); }
      g.fillStyle = '#4c463f'; for (let i = 0; i < 15; i++) { const y = .03 + r(i, 4) * .6; g.fillRect(at(y) - 4 * (1 - y), 512 - y * 494, 7 * (1 - y) * (.5 + r(i, 5) * .5), 2); }
      for (let i = 0; i < 17; i++) { const t = i / 17, y = .3 + .62 * t, s = i % 2 ? 1 : -1; twig(at(y), 508 - y * 490, s * (.62 - t * .3 + r(i, 2) * .2), 68 * (1 - t * t * .72) * (.75 + r(i, 3) * .4), 2.6, i + 1); }
      twig(at(.88), 77, 0, 34, 2.4, 18);
    }
  });
}
/** Leaves on cards. Each tree shows other pictures of the row than its neighbour, and a card thins out when it is seen from its edge. dense: so full of boughs that it looks darker from afar. */
function foliage(map: THREE.Texture, columns: number, step: number, colour: number, dense: boolean) {
  const m = new THREE.MeshLambertMaterial({ map, color: colour, alphaTest: .33, alphaToCoverage: true, side: THREE.DoubleSide });
  m.defines = { SHEET: '', COLUMNS: columns.toFixed(1), STEP: step.toFixed(6), DENSE: dense ? '1.' : '0.' };
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float shade; varying float lit_;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float who_ = fract(dot(instanceMatrix[3].xz, vec2(.3191, .8317)));
      lit_ = shade * (.8 + .28 * fract(who_ * 7.3));
      if (vMapUv.x < COLUMNS * STEP) { vMapUv.x += floor(who_ * COLUMNS) * STEP; if (vMapUv.x > COLUMNS * STEP) vMapUv.x -= COLUMNS * STEP; }`);
    s.uniforms.uClear = world.clear;
    s.fragmentShader = 'uniform float uClear; varying float lit_;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      ${ROOM}
      vec4 sampledDiffuseColor = texture2D(map, vMapUv);
      sampledDiffuseColor.rgb /= max(sampledDiffuseColor.a, .2); // small copies of the picture are mixed with the empty space around the tree
      diffuseColor *= sampledDiffuseColor;
      float far_ = length(vViewPosition), edge_ = abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), vViewPosition)) / far_;
      diffuseColor.a *= smoothstep(.03, .26, edge_) * (1. + .75 * smoothstep(90., 600., far_));
      diffuseColor.rgb *= (.42 + .72 * lit_) * mix(vec3(1.), vec3(.3, .4, .39), DENSE * smoothstep(60., 420., far_)); // the dark gaps between the boughs, too fine for the picture from afar`).replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      normal = normalize(normalize(vNormal) + .4 * normalize(vViewPosition));`);
  };
  return m;
}

function wood(): THREE.Group {
  const { front, rest, aspens } = planted(), o = new THREE.Group(), m = new THREE.Matrix4(), size = new THREE.Vector3(), tone = new THREE.Color();
  // The narrow finger beside the chair, from the same aerial slices as Howelsen woods.
  // From above, a strip with five crowns here looked like a fence across the snow.
  const finger: P2[] = [[196,-56],[220,-56],[212,20],[192,115],[172,153],[120,153],[156,115],[180,39]];
  const summer = rest.length;
  for (let j = -10; j < 26; j++) for (let i = 20; i < 37; i++) {
    const x = (i + hash(i,j,51))*6, z = (j + hash(i,j,52))*6;
    if (depth(finger,x,z) < hash(i,j,53)*4 || room(x,z) < 2 || away(x,z,[288,-10],[-11,285]) < 81) continue;
    const h = 8 + 14*hash(i,j,54);
    rest.push([x,z,h,.16*h+.5]);
  }
  // The snow is in the picture, bough by bough. The needles of scene/snow.ts would lay it over whole cards, so these meshes do not ask for them.
  const needles = foliage(boughs(true), 5, COLUMN, 0xffffff, true), near = new THREE.InstancedMesh(crown(true), needles, front.length), deep = new THREE.InstancedMesh(crown(false), needles, rest.length);
  deep.userData.summer = summer;
  const pale: number[][] = [[], [], [], []];
  for (let k = 0; k < 2; k++) {
    const c = Math.cos(k * 1.5 + .2), s = Math.sin(k * 1.5 + .2);
    for (const [x, y] of [[-1, -.03], [1, -.03], [1, 1], [-1, -.03], [1, 1], [-1, 1]]) { pale[0].push(c * x, y, s * x); pale[1].push(c * x * .6, .8, s * x * .6); pale[2].push((k + .5 + x * .47) * 170 / 512, (y + .03) / 1.03); pale[3].push(.9); }
  }
  const bare = new THREE.InstancedMesh(shaped(pale[0], pale[1], pale[2], pale[3]), foliage(aspen(false), 3, 170 / 512, 0xb2b1ad, false), aspens.length);
  for (const [mesh, trees] of [[near, front], [deep, rest], [bare, aspens]] as const) {
    trees.forEach(([x, z, h, w], i) => {
      const a = hash(x * 9, z * 9), b = drift(x, z, 30, 8);
      mesh.setMatrixAt(i, m.makeRotationY(x * 3.53 + z).scale(size.set(w, h, w)).setPosition(x, -.1, z));
      if (mesh !== bare) mesh.setColorAt(i, tone.setRGB(.8 + a * .28 + b * .14, .84 + a * .26, .82 + a * .24 - b * .1));
    });
    mesh.castShadow = true; Object.assign(mesh.userData, { trees, sink: .1, wait: trees.map((_, i) => i) });
    o.add(mesh);
  }
  return o;
}

export default [{
  name: 'Howelsen wood', lat: 40.48235, lon: -106.84033,
  build: wood,
  fit(o, land) {
    // A finer tile can move the ground under trees that stand already.
    const now = [[-60, -120], [-40, -20], [-50, 90], [20, 60], [30, 110], [-110, 60], [-90, -250]].map(([x, z]) => land(o.position.x + x, o.position.z + z)), was: (number | null)[] = o.userData.ground ?? [];
    const moved = now.some((y, i) => y !== null && (was[i] ?? null) !== null && Math.abs(y - was[i]!) > .02);
    o.userData.ground = now.map((y, i) => y ?? was[i] ?? null);
    for (const mesh of o.children as THREE.InstancedMesh[]) {
      const { trees, sink } = mesh.userData as { trees: Tree[]; sink: number }, at = mesh.instanceMatrix.array, wait: number[] = moved ? trees.map((_, i) => i) : mesh.userData.wait;
      if (!wait.length) continue;
      mesh.userData.wait = wait.filter((i) => {
        const y = land(o.position.x + trees[i][0], o.position.z + trees[i][1]);
        if (y !== null) at[i * 16 + 13] = y - o.position.y - sink;
        else if (!moved) at[i * 16 + 13] = -900; // out of sight until its tile is there
        return y === null;
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.boundingSphere = null;
    }
  },
  visit(o, _time, _night, _x, _z, world) {
    // The hand-planted fringe also follows the winter widths of the runs.
    if (world.pistes && !o.userData.cut) {
      o.userData.cut = true;
      for (const mesh of o.children as THREE.InstancedMesh[]) {
        (mesh.userData.trees as Tree[]).forEach(([x,z], i) => {
          if (world.pistes!.at(o.position.x+x, o.position.z+z)) mesh.instanceMatrix.array.fill(0, i*16, i*16+12);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (o.userData.seen) return false;
    o.userData.seen = true;
    const deep = o.children[1] as THREE.InstancedMesh;
    if (!world.region.snow) deep.count = deep.userData.summer;
    // As with the other trees far away, only the widest shadow map asks for them.
    for (const mesh of o.children) mesh.layers.set(1);
    if (!world.region.snow) for (const [i, map] of [[0, boughs(false)], [2, aspen(true)]] as const) {
      const m = (o.children[i] as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>).material;
      m.map?.dispose(); m.map = map; if (!i) m.color.setRGB(1.3, 1.35, 1.2);
    }
    return false;
  },
}] satisfies Landmark[];
