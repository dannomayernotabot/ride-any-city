import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, Facade, lights, made, prism, rect, type Made, type P2, type P3, type Parts } from '../../../src/landmarks/kit';

// Roofs, gables, portals and entrances of the everyday shops of Steamboat, on top of the houses of the map. Only Ski Haus is drawn whole and clears its house.
// The walls up to 4.1 m come from more/everyday-fronts.json (floors 1, top flat): list and models belong together.
// Outlines are those of OpenStreetMap. Roof shapes and heights are measured in the laser scan of the USGS (CO_CONMGaps_D24, 2024/25, public domain),
// roof colours read from the USGS/USDA aerial. Doors, panes, wall colours and the exact place of the letters are an estimate.
// Every shop is drawn in its own frame: u along the building, v to its right, y over the level on which the map puts the walls.

const WALL = 4.1;
/** How far glass stands before the outline. The walls of the map are a hand's width proud of it and would swallow anything thinner. */
const GLASS = 0.24, COVER = 0.34;
interface Word { text: string; w: number; h: number; ink: string; m: THREE.Matrix4 }
interface Ridge { axis: 'u' | 'v'; at: number; from: number; to: number; l: number; r: number; top: number; el: number; er?: number; roof: number; wall?: [Made, number]; low?: number; over?: number; end?: [number, number]; edge?: number; band?: [number, number] }

class Shop {
  readonly o = new THREE.Group(); readonly inner = new THREE.Group(); readonly posts: P2[][] = [];
  private bins = new Map<Made, Parts>(); private words: Word[] = []; private frame = new THREE.Matrix4(); private glow?: THREE.MeshStandardMaterial; private rooms: Parts = []; private lit?: THREE.Mesh;
  constructor(private angle: number, look: number, private ring: P2[], private lift = 0) { this.inner.rotation.y = ((look - angle) * Math.PI) / 180; this.o.add(this.inner); }

  put(what: Made, ...g: Parts) { const b = this.bins.get(what) ?? this.bins.set(what, []).get(what)!; for (const p of g) b.push(p.applyMatrix4(this.frame)); return this; }
  /** A finished mesh in the frame of the shop. */
  extra(o: THREE.Mesh) { this.inner.add(o); return this; }
  /** The bright room behind a door, seen only after dark. */
  room(g: THREE.BufferGeometry) { this.rooms.push(dye(g, 0xffe2b8).applyMatrix4(this.frame)); }
  /** What f draws stands in a frame of its own: middle (u, v), turned by `angle` from the frame of the shop. */
  turned(u: number, v: number, angle: number, f: () => void) { const old = this.frame; this.frame = old.clone().multiply(new THREE.Matrix4().makeRotationY((-angle * Math.PI) / 180).setPosition(u, 0, v)); f(); this.frame = old; }
  /** A body without hollows from its faces. Which way round they are given does not matter. */
  solid(what: Made, colour: number, faces: P3[][]) {
    const all = faces.flat(), mid = all.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / all.length), pos: number[] = [];
    for (const f of faces) {
      const [a, b, c] = f, n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      const q = n[0] * (a[0] - mid[0]) + n[1] * (a[1] - mid[1]) + n[2] * (a[2] - mid[2]) < 0 ? [...f].reverse() : f;
      for (let i = 2; i < q.length; i++) pos.push(...q[0], ...q[i - 1], ...q[i]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return this.put(what, dye(g, colour));
  }
  /** A sheet with the corners q as its upper side, t thick. */
  sheet(what: Made, colour: number, q: P3[], t: number) { const d = q.map(([x, y, z]): P3 => [x, y - t, z]); return this.solid(what, colour, [q, d, ...q.map((a, i) => { const j = (i + 1) % q.length; return [a, q[j], d[j], d[i]]; })]); }
  block(what: Made, colour: number, w: number, h: number, d: number, u: number, y: number, v: number) { return this.put(what, dye(box(w, h, d, u, y + h / 2, v), colour)); }

  /** A roof with one ridge, its gable walls, and boards along all edges. */
  ridge(o: Ridge) {
    const { axis, at, l, r, top, el, er = el, over = 0.7, roof, edge = 0x4d3a2c, low = WALL } = o, [e0, e1] = o.end ?? [0.6, 0.6], a = o.from - e0, b = o.to + e1, t = 0.22;
    const P = (c: number, y: number, s: number): P3 => (axis === 'u' ? [s, y, c] : [c, y, s]);
    if (o.wall) {
      const line: P2[] = [[l, low], [r, low], [r, er - t], [at, top - t * 0.7], [l, el - t]], ends = [o.from, o.to].map((s) => line.map(([c, y]) => P(c, y, s)));
      this.solid(o.wall[0], o.wall[1], [...ends, ...line.map((_, i) => { const j = (i + 1) % line.length; return [ends[0][i], ends[0][j], ends[1][j], ends[1][i]]; })]);
    }
    for (const [c, y] of [[l, el], [r, er]]) {
      const k = (y - top) / Math.abs(c - at), out = c + Math.sign(c - at) * over, down = y + k * over, q = (d: number, up: number, s: number) => P(at + (out - at) * d, top + (down - top) * d + up, s);
      this.sheet('slate', roof, [q(0, 0, a), q(0, 0, b), q(1, 0, b), q(1, 0, a)], t);
      if (o.band) { const d = o.band[0] / 2 / Math.abs(out - at); this.sheet('copper', o.band[1], [q(0, 0.05, a), q(0, 0.05, b), q(d, 0.05, b), q(d, 0.05, a)], 0.08); }
      // Eaves board, and rake boards at the ends that can be seen.
      this.sheet('paint', edge, [P(out, down - 0.02, a), P(out, down - 0.02, b), P(out + Math.sign(c - at) * 0.07, down - 0.02, b), P(out + Math.sign(c - at) * 0.07, down - 0.02, a)], 0.3);
      for (const [s, e, n] of [[a, e0, -1], [b, e1, 1]]) if (e > 0) this.sheet('paint', edge, [q(0, 0.03, s), q(1, 0.03, s), q(1, 0.03, s + n * 0.08), q(0, 0.03, s + n * 0.08)], 0.36);
    }
    return this;
  }
  /** Beams of an open gable. */
  truss(axis: 'u' | 'v', at: number, s: number, half: number, top: number, low: number, colour: number, k = 0.24) {
    const P = (c: number, y: number, d: number): P3 => (axis === 'u' ? [s + d, y, at + c] : [at + c, y, s + d]), beam = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n: P2 = [(-(b[1] - a[1]) / l) * k / 2, ((b[0] - a[0]) / l) * k / 2]; const ring = [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]; const f = ring.map(([c, y]) => P(c, y, -k / 2)), g = ring.map(([c, y]) => P(c, y, k / 2)); this.solid('wood', colour, [f, g, ...f.map((p, i) => { const j = (i + 1) % 4; return [p, f[j], g[j], g[i]]; })]); };
    beam([-half, low], [half, low]); beam([0, low], [0, top]); beam([-half * 0.55, low], [0, low + (top - low) * 0.62]); beam([half * 0.55, low], [0, low + (top - low) * 0.62]); beam([-half, low], [0, top]); beam([half, low], [0, top]);
    return this;
  }
  /** Walls above those of the map, flush with them, with a board over the seam and a cap. */
  upper(ring: P2[], y1: number, what: Made, colour: number, trim: number, deck = 0xc9c5bd, y0 = WALL) {
    this.put(what, prism(ring, y0, y1, colour)); if (y0 === WALL) this.put('paint', prism(moved(ring, 0.07), y0 - 0.12, y0 + 0.16, trim));
    return this.put('paint', prism(moved(ring, 0.14), y1 - 0.32, y1 + 0.1, trim), prism(moved(ring, 0.24), y1 + 0.02, y1 + 0.16, trim)).put('concrete', prism(moved(ring, -0.35), y1, y1 + 0.2, deck));
  }
  /** A sloping roof all round the edge of a flat one. */
  skirt(ring: P2[], y0: number, y1: number, inset: number, over: number, roof: number, edge: number) {
    const a = moved(ring, over), b = moved(ring, -inset), t = 0.2;
    ring.forEach((_, i) => { const j = (i + 1) % ring.length; if (Math.hypot(a[j][0] - a[i][0], a[j][1] - a[i][1]) < 0.3) return;
      this.solid('slate', roof, [[[a[i][0], y0, a[i][1]], [a[j][0], y0, a[j][1]], [b[j][0], y1, b[j][1]], [b[i][0], y1, b[i][1]]], [[a[i][0], y0 - t, a[i][1]], [a[j][0], y0 - t, a[j][1]], [b[j][0], y0 - t, b[j][1]], [b[i][0], y0 - t, b[i][1]]], [[a[i][0], y0, a[i][1]], [a[j][0], y0, a[j][1]], [a[j][0], y0 - t, a[j][1]], [a[i][0], y0 - t, a[i][1]]], [[b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], [b[j][0], y0 - t, b[j][1]], [b[i][0], y0 - t, b[i][1]]]]); });
    return this.put('paint', prism(moved(ring, over + 0.05), y0 - 0.3, y0 - 0.03, edge)).put('concrete', prism(moved(ring, 0.05 - inset), y0 - 0.1, y0 + 0.04, 0x8f8c86));
  }
  /** A roof that rises from four sides to a point or a short ridge. */
  hip(u: number, v: number, w: number, d: number, y0: number, y1: number, over: number, roof: number, edge: number, left = 0.04) {
    return this.put('slate', prism(rect(w + 2 * over, d + 2 * over, u, v), y0, y1, roof, rect(Math.max(0.05, w - d) + left, Math.max(0.05, d - w) + left, u, v))).put('paint', prism(rect(w + 2 * over + 0.12, d + 2 * over + 0.12, u, v), y0 - 0.26, y0 + 0.02, edge));
  }
  /** The wall from a to b as one sees it from outside: a is the left end. */
  front(a: P2, b: P2) { return new Front(this, a, b, (text, w, h, ink, m) => this.words.push({ text, w, h, ink, m: this.frame.clone().multiply(m) })); }
  post(u: number, v: number, r: number) { this.posts.push(rect(r, r, u, v)); return this; }

  /** All letters of a shop share one picture and one draw. Copies behind the front give them their depth. */
  private letters() {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, row = 100, pos: number[] = [], nor: number[] = [], uv: number[] = [], tone: number[] = [], p = new THREE.Vector3(), n = new THREE.Vector3();
    c.width = 1024; c.height = this.words.length * row;
    this.words.forEach(({ text, w, h, ink, m }, i) => {
      const wide = Math.min(1016, (88 * w) / h), high = (wide * h) / w; g.save(); g.font = '800 100px "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif'; g.fillStyle = ink; g.textBaseline = 'alphabetic';
      const s = g.measureText(text), up = s.actualBoundingBoxAscent; g.translate(4, i * row + 6); g.scale(wide / (s.actualBoundingBoxRight + s.actualBoundingBoxLeft), high / up); g.fillText(text, s.actualBoundingBoxLeft, up); g.restore();
      n.set(0, 0, 1).transformDirection(m);
      for (let k = 0; k < 5; k++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { p.set((x - 0.5) * w, y * h, 0.03 + k * 0.025).applyMatrix4(m); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((4 + x * wide) / 1024, 1 - (i * row + 6 + (1 - y) * high) / c.height); const t = k === 4 ? 1 : 0.32; tone.push(t, t, t); }
    });
    const map = new THREE.CanvasTexture(c), b = new THREE.BufferGeometry(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
    this.glow = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.05, vertexColors: true, alphaTest: 0.42, roughness: 0.5, side: THREE.DoubleSide });
    this.glow.userData.frosted = true; const o = new THREE.Mesh(b, this.glow); o.userData.ownMap = true; return o;
  }
  done() { for (const [what, parts] of this.bins) this.inner.add(made(parts, what)); if (this.words.length) this.inner.add(this.letters());
    if (this.rooms.length) { this.lit = lights(this.rooms, 0xffc98c); (this.lit.material as THREE.Material).userData.frosted = true; this.lit.visible = this.lit.castShadow = false; this.inner.add(this.lit); }
    this.o.userData.shop = this; return this.o; }
  /** The map sets a house on the lowest corner plus six tenths of the slope below it. The same rule puts the model on it. */
  fit(land: (x: number, z: number) => number | null) {
    const { x, y, z } = this.o.position, a = (this.angle * Math.PI) / 180, C = Math.cos(a), S = Math.sin(a); let low = Infinity, high = -Infinity;
    for (const [u, v] of this.ring) { const h = land(x + u * C - v * S, z + u * S + v * C); if (h === null) return; low = Math.min(low, h); high = Math.max(high, h); }
    this.inner.position.y = low + Math.min(high - low, 2.5) * 0.6 + this.lift - y;
  }
  shine(night: number) { if (this.glow) this.glow.emissiveIntensity = 0.05 + night * 0.8; if (this.lit) { this.lit.visible = night > 0.04; (this.lit.material as THREE.MeshStandardMaterial).emissiveIntensity = night * 0.6; } }
}

/** Works on one wall: x along it from its middle, y up, out away from it. */
class Front {
  private m: THREE.Matrix4;
  constructor(private s: Shop, [ax, az]: P2, [bx, bz]: P2, private word: (text: string, w: number, h: number, ink: string, m: THREE.Matrix4) => void) { this.m = new THREE.Matrix4().makeRotationY(Math.atan2(az - bz, bx - ax)).setPosition((ax + bx) / 2, 0, (az + bz) / 2); }
  board(what: Made, colour: number, x: number, y: number, w: number, h: number, d: number, out = 0) { this.s.put(what, dye(box(w, h, d, x, y + h / 2, out + d / 2), colour).applyMatrix4(this.m)); return this; }
  /** A piece of plain wall over what the map puts there itself: windows, a door. Panes in front of it take out = COVER. */
  cover(what: Made, colour: number, x: number, w: number, y0: number, y1: number) { return this.board(what, colour, x, y0, w, y1 - y0, COVER); }
  /** A flat shape in front of the wall. */
  shape(what: Made, colour: number, shape: THREE.Shape, x: number, y: number, d: number, out = 0) { this.s.put(what, dye(new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 12 }).translate(x, y, out), colour).applyMatrix4(this.m)); return this; }
  sign(text: string, x: number, y: number, w: number, h: number, ink: string, out = 0) { this.word(text, w, h, ink, this.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, out))); return this; }
  /** Glass in a frame with n fields. With doors the two in the middle go down to the ground and have handles. */
  pane(x: number, y: number, w: number, h: number, n: number, frame = 0x3a3733, doors = false, out = 0) {
    this.board('glass', 0x55676c, x, y, w, h, GLASS, out); const b = 0.09;
    for (const k of [y, y + h - b]) this.board('paint', frame, x, k, w + b, b, GLASS + 0.09, out);
    for (let i = 0; i <= n; i++) this.board('paint', frame, x - w / 2 + (w * i) / n, y, b, h, GLASS + 0.09, out);
    if (h > 2.6) this.board('paint', frame, x, y + 2.25, w, b, GLASS + 0.08, out);
    if (doors) { for (let i = 0; i < n; i++) this.s.room(box(w / n - b, h - 0.5, 0.02, x - w / 2 + (w * (i + 0.5)) / n, y + h / 2 + 0.1, out + GLASS + 0.01).applyMatrix4(this.m)); this.board('paint', 0xc9ccca, x - 0.13, y + 0.75, 0.05, 0.75, 0.07, out + GLASS + 0.09).board('paint', 0xc9ccca, x + 0.13, y + 0.75, 0.05, 0.75, 0.07, out + GLASS + 0.09).board('concrete', 0x9a958c, x, y - 0.3, w + 0.8, 0.34, 1.3, out); if (n % 2) this.board('paint', frame, x, y, b, h, GLASS + 0.09, out); }
    return this;
  }
}

const area = (p: P2[]) => p.reduce((a, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * z; }, 0) / 2;
/** The outline with every side moved out by d metres (in, if d is negative). */
function moved(p: P2[], d: number): P2[] {
  const turn = Math.sign(area(p)), n = p.length, side = p.map(([x, z], i): P2 => { const [u, v] = p[(i + 1) % n], l = Math.hypot(u - x, v - z) || 1; return [(turn * (v - z)) / l, (-turn * (u - x)) / l]; });
  return p.map(([x, z], i) => { const a = side[(i + n - 1) % n], b = side[i], k = d / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [x + (a[0] + b[0]) * k, z + (a[1] + b[1]) * k]; });
}
/** The posts of a shop stand in its own frame, a landmark wants them in the one that looks to the front. */
const shop = (name: string, lat: number, lon: number, angle: number, look: number, ring: P2[], draw: (s: Shop) => void, posts: P2[] = [], thick = 0.4, lift = 0, whole = false): Landmark => {
  const a = ((angle - look) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), solid = [...posts.map(([u, v]) => rect(thick, thick, u, v)), ...(whole ? [ring] : [])];
  return {
    name, lat, lon, look, ...(whole ? { clear: 4 } : {}), ...(solid.length ? { body: solid.map((o) => o.map(([x, z]): P2 => [x * c - z * s, x * s + z * c])) } : {}),
    build() { const o = new Shop(angle, look, ring, lift); draw(o); return o.done(); },
    fit(o, land) { (o.userData.shop as Shop).fit(land); },
    move(o, _time, night) { (o.userData.shop as Shop).shine(night); },
  };
};

const RED = '#d3242c', TAN = 0xb0a48f, STUCCO = 0xc9b492, STONE = 0x99836c, DARK = 0x4d3a2c;

// ---- Safeway: a flat hall, along its west side a porch with a pitched roof and two gables. The larger one stands over the entrance.
const SAFEWAY: P2[] = [[-28.4, 5.2], [-28.3, -12.3], [-29.8, -12.3], [-29.8, -26], [-28.2, -26], [-28.1, -31.4], [-21.5, -31.3], [-21.4, -52.7], [27.7, -52.3], [27.1, 32.3], [15.3, 32.3], [15.3, 35.2], [-11.3, 35], [-11.3, 32.1], [-22, 32], [-21.9, 19.1], [-28.5, 19.1], [-28.4, 14.2], [-30, 14.2], [-30, 5.2]];
const safeway = (s: Shop) => {
  s.upper([[-21.5, -52.6], [27.6, -52.3], [27.1, 32.2], [-21.95, 32]], 7.1, 'concrete', STUCCO, 0x6d5441);
  // The porch: its roof climbs from the west to a crest and falls back to the hall.
  const line: P2[] = [[-28.35, WALL], [-28.35, 5.5], [-23, 8.65], [-21, 8.45], [-20.6, WALL]], ends = [-31.3, 19].map((v) => line.map(([u, y]): P3 => [u, y, v]));
  s.solid('concrete', STUCCO, [...ends, ...line.map((_, i) => { const j = (i + 1) % line.length; return [ends[0][i], ends[0][j], ends[1][j], ends[1][i]]; })]);
  s.sheet('slate', TAN, [[-29.1, 5.35, -31.9], [-23, 8.95, -31.9], [-23, 8.95, 19.6], [-29.1, 5.35, 19.6]], 0.24).sheet('slate', TAN, [[-23, 8.95, -31.9], [-23, 8.95, 19.6], [-20.2, 7.2, 19.6], [-20.2, 7.2, -31.9]], 0.24);
  s.block('paint', DARK, 0.08, 0.34, 51.5, -29.13, 5.02, -6.15);
  s.ridge({ axis: 'u', at: -19.15, from: -29.8, to: -20.8, l: -26, r: -12.3, top: 10.3, el: 6.75, roof: TAN, wall: ['concrete', 0xd2bd9b], end: [0.6, 0] });
  s.ridge({ axis: 'u', at: 9.7, from: -30, to: -20.8, l: 5.2, r: 14.2, top: 8.95, el: 6.55, roof: TAN, wall: ['concrete', 0xd2bd9b], end: [0.6, 0] });
  const north = s.front([-29.8, -26], [-29.8, -12.3]), south = s.front([-30, 5.2], [-30, 14.2]), mid = s.front([-28.35, -12.3], [-28.35, 5.2]);
  for (const x of [-6.35, 6.35]) north.board('ashlar', STONE, x, -1.6, 1.1, 5.9, 0.35);
  for (const x of [-4, 4]) south.board('ashlar', STONE, x, -1.6, 1, 5.9, 0.35);
  north.board('paint', 0x6d5441, 0, 4, 13.8, 0.3, 0.14).pane(0, G.safeway, 9.4, 3.2, 6, 0x3a3733, true).sign('SAFEWAY', 0, 6.05, 8.3, 1.45, RED);
  south.board('paint', 0x6d5441, 0, 4, 9.1, 0.3, 0.14).pane(0, G.safeway, 5.2, 2.9, 4, 0x3a3733, true).sign('PHARMACY', 0, 5.5, 4.2, 0.6, RED);
  for (const x of [-5.8, 0, 5.8]) mid.pane(x, G.safeway + 0.6, 3.8, 2.1, 3);
};

// ---- City Market: a flat box, two gabled portals on the south side and lean-to roofs over the walk between them.
const CITY: P2[] = [[-48.7, -42.42], [-35.87, -54.34], [12.09, -54.37], [12.09, -46.81], [22.44, -46.81], [22.44, -42.46], [28.63, -42.47], [28.64, 9.74], [24.69, 13.05], [24.69, 14.59], [23.86, 14.59], [22.66, 17.57], [20.2, 18.67], [-44.89, 18.7], [-46.31, 17.33], [-46.31, 14.63], [-48.69, 12.82], [-48.7, -9.67]];
const cityMarket = (s: Shop) => {
  s.upper(CITY, 6.35, 'concrete', 0xc8b18f, 0x7b3a2c, 0x4c5b64);
  s.ridge({ axis: 'v', at: -31.2, from: 18, to: 19.5, l: -36.8, r: -25.6, top: 10.1, el: 7.4, roof: 0x5a5f62, wall: ['concrete', 0xd6c3a2], low: -1.4, over: 0.5, end: [0, 0.4], edge: 0x7b3a2c });
  s.ridge({ axis: 'v', at: 3.7, from: 18.4, to: 20.6, l: -1.4, r: 8.8, top: 9.2, el: 6.95, roof: 0x5a5f62, wall: ['concrete', 0xd6c3a2], low: -1.4, over: 0.5, end: [0, 0.4], edge: 0x7b3a2c });
  for (const [a, b] of [[-25.4, -1.8], [9.2, 20]]) {
    s.sheet('slate', 0xb18f7a, [[a, 3.25, 20.9], [b, 3.25, 20.9], [b, 4.75, 18.6], [a, 4.75, 18.6]], 0.2).block('paint', 0x7b3a2c, b - a, 0.28, 0.08, (a + b) / 2, 2.98, 20.92);
    const n = Math.round((b - a) / 5.8), f = s.front([a, 18.7], [b, 18.7]); for (let i = 0; i < n; i++) f.pane(((i + 0.5) / n - 0.5) * (b - a), G.city + 0.7, (b - a) / n - 1.5, 1.9, 3);
  }
  const west = s.front([-36.8, 19.5], [-25.6, 19.5]), east = s.front([-1.4, 20.6], [8.8, 20.6]);
  for (const x of [-5, 5]) west.board('brick', 0x8d6c55, x, -1.4, 1.2, 5, 0.3); for (const x of [-4.5, 4.5]) east.board('brick', 0x8d6c55, x, -1.4, 1.2, 5, 0.3);
  west.board('paint', 0x7b3a2c, 0, 3.9, 11.3, 0.24, 0.12).pane(0, G.west, 7.6, 3, 6, 0x3a3733, true).sign('PHARMACY', 0, 5, 4.6, 0.62, RED);
  east.board('paint', 0x7b3a2c, 0, 3.9, 10.3, 0.24, 0.12).pane(0, G.city, 6.8, 3, 6, 0x3a3733, true).sign('CITY MARKET', 0, 5.2, 8.6, 1.2, RED);
};

// ---- Walmart: the gabled portal in the long east wall. v points away from the parking lot here.
const WALMART: P2[] = [[-81.3, 3.6], [-68.6, -9.8], [2.6, -9.75], [53.95, -9.7], [53.95, 22.8], [50.9, 22.8], [50.9, 42.3], [41.5, 42.3], [41.5, 51.8], [22.5, 51.8], [22.5, 64.9], [-1.9, 64.9], [-24.9, 53.9], [-24.9, 50.2], [-34.2, 50.2], [-34.2, 11.9], [-72.6, 11.9]];
const walmart = (s: Shop) => {
  s.upper(WALMART, 6.8, 'concrete', 0xb9a488, 0x6d5a49);
  s.put('concrete', prism(rect(20.4, 3, 4, -10.9), -1.6, 8.1, 0xc4b196)).put('paint', prism(rect(20.7, 3.3, 4, -10.9), 7.85, 8.25, 0x6d5a49));
  s.ridge({ axis: 'v', at: 3.7, from: -12.8, to: -9.4, l: -3.4, r: 10.8, top: 11.7, el: 8.3, roof: 0xb18f7a, wall: ['concrete', 0xcdbb9f], low: -1.6, over: 0.6, end: [0.5, 0] });
  const f = s.front([10.8, -12.8], [-3.4, -12.8]);
  for (const x of [-6.4, 6.4]) f.board('ashlar', 0x8a7360, x, -1.6, 1.3, 5.6, 0.3);
  f.board('paint', 0x6d5a49, 0, 4, 14.3, 0.26, 0.12).pane(0, G.walmart, 9, 3.1, 8, 0x3a3733, true).sign('WALMART', 0, 6, 8.6, 1.4, '#f3f6f8');
  s.front([14.2, -12.4], [10.8, -12.4]).pane(0, G.walmart + 0.5, 2.4, 2.2, 2);
  s.front([21, -9.7], [14.2, -9.7]).sign('PHARMACY', 0, 4.9, 4.2, 0.6, '#f3f6f8');
};

// ---- Walgreens: a tall portal on the cut corner, sloping roofs over the east part, a tower in the south-east.
const WALGREENS: P2[] = [[-16, -20.4], [8.7, -20.4], [8.7, -18.1], [21.5, -18.1], [21.5, 12.8], [-9.9, 12.8], [-16, 7.3]];
const walgreens = (s: Shop) => {
  const brick = 0xc8a688, pale = 0xd9c8ab;
  s.upper([[-16, -20.4], [8.7, -20.4], [8.7, 12.8], [-9.9, 12.8], [-16, 7.3]], 7.5, 'brick', brick, pale);
  const tower: P2[] = [[-16.1, 4.6], [-16.1, 7.35], [-9.95, 12.95], [-5.4, 12.95], [-5.4, 9], [-9.4, 4.6]];
  s.put('brick', prism(tower, 7.4, 10.1, brick)).put('paint', prism(moved(tower, 0.35), 9.9, 10.25, pale), prism(moved(tower, 0.12), 7.3, 7.62, pale));
  for (const [v0, v1, a, b] of [[-18.1, -4, 9.4, 11.3], [-4, 5.6, 9.1, 9.4], [5.6, 12.8, 9.4, 11.3]]) {
    const line: P2[] = [[9.3, WALL], [21.5, WALL], [21.5, b], [9.3, a]], ends = [v0, v1].map((v) => line.map(([u, y]): P3 => [u, y, v]));
    s.solid('concrete', pale, [...ends, ...line.map((_, i) => { const j = (i + 1) % 4; return [ends[0][i], ends[0][j], ends[1][j], ends[1][i]]; })]).sheet('copper', 0xb3b2b4, [[8.7, a + 0.12, v0 - 0.4], [22.1, b + 0.2, v0 - 0.4], [22.1, b + 0.2, v1 + 0.4], [8.7, a + 0.12, v1 + 0.4]], 0.24);
  }
  s.put('brick', prism(rect(3.9, 3, 19.7, 11.4), WALL, 12.2, brick)).put('paint', prism(rect(4.7, 3.8, 19.7, 11.4), 12.05, 12.4, pale));
  const corner = s.front([-16, 7.3], [-9.9, 12.8]), south = s.front([-9.9, 12.8], [21.5, 12.8]);
  corner.pane(0, G.walgreens, 4.8, 3.2, 4, 0x3a3733, true).board('paint', pale, 0, 4, 8.1, 0.26, 0.14).sign('WALGREENS', 0, 5.5, 7.1, 0.95, RED);
  s.block('paint', pale, 14.5, 0.34, 3, 1.8, 3.5, 14.4); for (const u of [-5, -0.4, 4.2, 8.6]) s.block('ashlar', 0xa08c76, 0.5, 5.2, 0.5, u, -1.6, 15.5);
  for (const x of [-9.7, -4.9, 0.1]) south.pane(x - 4.4, G.walgreens + 0.6, 3.4, 2, 3);
};

// ---- Post office: brown shingles, a long ridge, a cross gable down to the porch on Lincoln, a hipped dormer behind.
const POST: P2[] = [[18.44, 5.5], [18.44, 6.92], [17.19, 6.91], [17.17, 15.06], [12.78, 15.05], [12.77, 19.91], [-6.68, 19.91], [-6.66, 12.08], [-11.23, 12.07], [-11.24, 15.32], [-26.99, 15.31], [-26.99, 12.44], [-30.32, 12.44], [-30.23, -24.46], [12.33, -24.46], [12.3, -12.58], [18.49, -12.57], [18.48, -8], [26.02, -5.18], [25.84, 2.39]];
const postOffice = (s: Shop) => {
  const roof = 0x6f5240, brick: [Made, number] = ['brick', 0xc4a384], edge = 0x5a4233;
  s.ridge({ axis: 'u', at: -1.8, from: -21.6, to: 12.3, l: -24.4, r: 12.05, top: 11.9, el: 4.4, er: 6, roof, wall: brick, edge });
  s.sheet('slate', roof, [[-31, 4.15, -25], [-31, 4.15, 13], [-21.4, 6.95, 13], [-21.4, 6.95, -25]], 0.22).block('paint', edge, 0.08, 0.3, 38, -31, 3.88, -6);
  s.solid('brick', brick[1], [[[-30.2, WALL, -24.4], [-30.2, WALL, 12.4], [-21.6, WALL, 12.4], [-21.6, WALL, -24.4]], [[-30.2, 4.15, -24.4], [-30.2, 4.15, 12.4], [-21.6, 6.75, 12.4], [-21.6, 6.75, -24.4]], [[-30.2, WALL, 12.4], [-21.6, WALL, 12.4], [-21.6, 6.75, 12.4], [-30.2, 4.15, 12.4]], [[-30.2, WALL, -24.4], [-21.6, WALL, -24.4], [-21.6, 6.75, -24.4], [-30.2, 4.15, -24.4]]]);
  s.ridge({ axis: 'v', at: -19.1, from: 8, to: 15.3, l: -27, r: -11.25, top: 7.4, el: 4.9, roof, wall: brick, edge, end: [0, 0.6] });
  s.ridge({ axis: 'v', at: 9.4, from: -8, to: 9.6, l: -4, r: 18.4, top: 11.8, el: 6.2, er: 8, roof, wall: ['brick', brick[1]], edge });
  s.ridge({ axis: 'v', at: 4.6, from: 8, to: 19.9, l: -6.65, r: 17.1, top: 9.95, el: 5.1, er: 4.7, roof, wall: brick, edge });
  s.ridge({ axis: 'v', at: -9, from: -18, to: -3, l: -17, r: -1, top: 10.3, el: 6.9, roof, wall: brick, low: 5.5, edge });
  s.block('brick', 0xa9856a, 3.6, 7.5, 2.6, -4, 5.4, 1.6).block('paint', edge, 4, 0.25, 3, -4, 12.7, 1.6);
  // The porch on brick piers in front of the doors, the name on its gable.
  s.ridge({ axis: 'v', at: 3.1, from: 19.9, to: 23.4, l: -6.2, r: 12.4, top: 7.5, el: 3.9, roof, wall: ['wood', 0xd8c8ac], low: 3.5, edge, end: [0, 0.5] });
  for (const u of [-5.6, 0.2, 6, 11.8]) s.block('brick', brick[1], 0.75, 6, 0.75, u, -2.4, 22.9);
  s.front([-6.2, 23.4], [12.4, 23.4]).sign('UNITED STATES POST OFFICE', 0, 4.3, 9.6, 0.62, '#2b528f');
  const f = s.front([-6.68, 19.91], [12.77, 19.91]); f.pane(0, G.post, 5.2, 3, 4, 0x3a3733, true); for (const x of [-6.3, 6.3]) f.pane(x, G.post + 0.8, 3.4, 1.8, 2);
  const w = s.front([-27, 15.31], [-11.24, 15.31]); for (const x of [-4.6, 0, 4.6]) w.pane(x, G.post + 0.9, 2.4, 1.6, 2);
};

// ---- Ski Haus: two gables that cross, a red band along both ridges, a red lantern in the middle, a porch to the south-west.
const SKI: P2[] = [[8.56, -8.17], [14.01, -8.17], [13.98, 8.52], [8.52, 8.52], [8.51, 13.97], [-8.19, 13.97], [-8.18, 8.52], [-13.74, 8.52], [-13.7, -8.17], [-8.13, -8.17], [-8.12, -13.63], [8.58, -13.63]];
// The map gives it two storeys, 7.5 m up to a flat top, and the list cannot lower that. So this one stands instead of the house of the map.
const skiHaus = (s: Shop) => {
  const roof = 0x6a4a35, red = 0x9c2b22, wood: [Made, number] = ['wood', 0x8a5b3c], edge = 0x5b3a28;
  s.put('wood', prism(SKI, -2, WALL + 0.1, wood[1]));
  s.ridge({ axis: 'u', at: 0.17, from: -13.7, to: 14, l: -8.17, r: 8.52, top: 10.7, el: 6.5, roof, wall: wood, edge, over: 1, end: [0.9, 0.9], band: [2, red] });
  s.ridge({ axis: 'v', at: 0.2, from: -13.6, to: 14, l: -8.15, r: 8.55, top: 10.72, el: 6.5, roof, wall: wood, edge, over: 1, end: [0.9, 4.4], band: [2, red] });
  s.put('wood', prism(rect(4.4, 4.4, 0.2, 0.2), 9, 12, red)).hip(0.2, 0.2, 4.4, 4.4, 12, 13.4, 0.35, red, 0x7a2019);
  for (const [a, b] of [[[-2, 2.4], [2.4, 2.4]], [[2.4, 2.4], [2.4, -2]], [[2.4, -2], [-2, -2]], [[-2, -2], [-2, 2.4]]] as P2[][]) s.front(a, b).pane(0, 10.95, 3.2, 0.85, 4, 0xe9dcc4);
  for (const u of [-7.6, -2.6, 3, 8]) s.block('ashlar', 0x8d7c68, 0.8, 3.2, 0.8, u, -2, 17.6).block('wood', edge, 0.36, 5.4, 0.36, u, 1.2, 17.6);
  s.truss('v', 0.2, 17.6, 7.9, 10.3, 6.35, edge, 0.3);
  s.front([-8.19, 13.97], [8.51, 13.97]).sign('SKI HAUS', 0.05, 4.85, 4.5, 0.95, '#f4ead6', 0.08);
  const seen: [P2, P2, boolean][] = [[[-8.19, 13.97], [8.51, 13.97], true], [[-13.7, -8.17], [-13.74, 8.52], true], [[13.98, 8.52], [14.01, -8.17], false], [[8.58, -13.63], [-8.12, -13.63], false]];
  for (const [a, b, door] of seen) { const f = s.front(a, b).board('wood', edge, 0, 4, 16.8, 0.24, 0.12); if (door) f.pane(0, G.ski, 5, 2.9, 6, edge, true); for (const x of [-5.3, 5.3]) f.pane(x, G.ski + 0.7, 3.6, 2, 3, edge); f.pane(0, 7, 3.2, 1.5, 3, edge); }
};

// ---- Ore House: the old barn. One gable from west to east, one to the south, low additions round them.
const ORE: P2[] = [[-11.82, 1.48], [-12.6, 1.48], [-12.6, -13.46], [0.44, -13.45], [0.45, -8.61], [13.23, -8.59], [13.24, 1.52], [4.53, 1.51], [4.54, 13.09], [-4.66, 13.07], [-4.67, 3.68], [-7.22, 8.11], [-13.54, 4.47]];
// The map takes it for a dwelling and gives it 3.65 m, so every wall here starts lower than elsewhere.
const oreHouse = (s: Shop) => {
  const roof = 0x958c7f, wood: [Made, number] = ['wood', 0x7d4a34], edge = 0xe0d2b8, low = 3.5;
  const lean = (p: P3[]) => s.solid('wood', wood[1], [p, p.map(([x, , z]): P3 => [x, low, z]), ...p.map((a, i) => { const b = p[(i + 1) % p.length]; return [a, b, [b[0], low, b[2]] as P3, [a[0], low, a[2]] as P3]; })]);
  s.ridge({ axis: 'u', at: -3.4, from: -12.64, to: 13.3, l: -8.6, r: 1.5, top: 7.7, el: 4.6, low, roof, wall: wood, edge });
  s.ridge({ axis: 'v', at: -0.05, from: -3, to: 13.18, l: -4.65, r: 4.55, top: 7.6, el: 5, low, roof, wall: wood, edge, end: [0, 0.6] });
  lean([[-12.66, 4.09, -13.52], [0.5, 4.09, -13.52], [0.5, 4.8, -8.4], [-12.66, 4.8, -8.4]]); lean([[-13.6, 4.04, 4.45], [-7.2, 4.04, 8.17], [-4.5, 4.58, 3.7], [-4.5, 4.58, 1], [-12.6, 4.58, 1]]);
  s.sheet('slate', 0x5e4a42, [[-13.1, 4.16, -14], [0.9, 4.16, -14], [0.9, 5, -8.3], [-13.1, 5, -8.3]], 0.16);
  s.sheet('slate', roof, [[-14, 4.18, 4.6], [-7.1, 4.18, 8.7], [-4.4, 4.75, 3.7], [-4.4, 4.75, 1], [-12.4, 4.75, 1]], 0.16);
  s.block('wood', wood[1], 0.7, 1.2, 0.7, -7.4, 7.3, -3.4).block('wood', wood[1], 0.7, 1.2, 0.7, 7.6, 7.3, -3.4);
  // The end towards the parking lot: hay door above, boards in the old pattern, the door of the restaurant beside it.
  const w = s.front([-12.6, -13.46], [-12.6, 1.48]), x = 2.6;
  w.board('wood', 0x5b3224, x, 5.15, 1.7, 1.5, 0.07); for (const q of [-0.85, 0.85]) w.board('paint', edge, x + q, 5.1, 0.12, 1.6, 0.11); for (const y of [5.05, 6.6]) w.board('paint', edge, x, y, 1.82, 0.12, 0.11);
  w.pane(x + 3.4, G.ore, 1.9, 2.4, 2, 0x5b3224, true); for (const q of [-5.4, -2.6]) w.pane(q, G.ore + 0.9, 1.3, 1.3, 2, edge);
  const v = s.front([-4.66, 13.08], [4.54, 13.09]); v.pane(0, G.ore + 0.8, 2.6, 1.6, 2, edge).pane(0, 5.3, 1.3, 1.1, 2, edge);
};

// ---- Alpine Bank: a skirt of pale green roof, two crossed gables above it, a square lantern, the drive-through in front.
const ALPINE: P2[] = [[6.92, -13.33], [15.26, -13.32], [15.27, -7.36], [16.39, -7.36], [16.39, 4.12], [15.27, 4.12], [15.28, 10.44], [5.05, 10.43], [5.05, 12.16], [-0.41, 12.15], [-0.4, 10.42], [-8.92, 10.41], [-8.91, 2.07], [-10.57, 2.07], [-10.59, -3.16], [-8.93, -3.16], [-8.93, -13.36], [-0.74, -13.35]];
const alpine = (s: Shop) => {
  const roof = 0x7f867a, wall: [Made, number] = ['concrete', 0xcbbb9f], edge = 0x4b5a3c, body: P2[] = [[-8.93, -13.36], [15.26, -13.32], [15.28, 10.44], [-8.92, 10.41]];
  s.skirt(body, 4.15, 5.3, 2.7, 0.8, roof, edge);
  s.ridge({ axis: 'v', at: 3.5, from: -11.4, to: 10.3, l: -3.6, r: 10.6, top: 9.9, el: 7.4, roof, wall, edge });
  s.ridge({ axis: 'u', at: -0.8, from: -6.6, to: 13.2, l: -7.6, r: 6, top: 9.92, el: 7.5, roof, wall, edge });
  s.put('concrete', prism(rect(3.4, 3.4, 3.5, -0.8), 8.8, 11.2, wall[1])).hip(3.5, -0.8, 3.4, 3.4, 11.1, 12.2, 0.4, roof, edge);
  for (const [a, b] of [[[5.2, -2.5], [1.8, -2.5]], [[1.8, 0.9], [5.2, 0.9]], [[1.8, -2.5], [1.8, 0.9]], [[5.2, 0.9], [5.2, -2.5]]] as P2[][]) s.front(a, b).pane(0, 10, 2.5, 0.9, 3, edge);
  s.front([10.6, -11.4], [-3.6, -11.4]).pane(0, 6, 5, 1.6, 5, edge); s.front([-3.6, 10.3], [10.6, 10.3]).pane(0, 6, 5, 1.6, 5, edge); s.front([-6.6, -7.6], [-6.6, 6]).pane(0, 6, 4.4, 1.6, 4, edge); s.front([13.2, 6], [13.2, -7.6]).pane(0, 6, 4.4, 1.6, 4, edge);
  s.ridge({ axis: 'v', at: 3.4, from: -26.6, to: -12, l: -1, r: 7.8, top: 5.75, el: 4.3, roof, wall, low: 3.62, edge, end: [0.4, 0] });
  const f = s.front([15.26, -13.32], [-8.93, -13.36]); f.pane(0, G.alpine, 3.2, 2.8, 4, edge, true); for (const x of [-9.4, 9.4]) f.pane(x, G.alpine + 0.8, 3, 1.9, 2, edge);
  for (const [a, b] of [[[-8.92, -13.3], [-8.92, -3.2]], [[15.28, 10.4], [15.28, 4.2]], [[-8.9, 10.42], [-0.4, 10.42]], [[5.05, 10.43], [15.28, 10.43]]] as P2[][]) { const w = Math.hypot(b[0] - a[0], b[1] - a[1]), g = s.front(a, b); for (const x of [-w / 4, w / 4]) g.pane(x, G.alpine + 0.8, 2.2, 1.9, 2, edge); }
};

// ---- Starbucks: a ring of sloping roof, small gables over the doors in the south and north.
const STAR: P2[] = [[-15.89, -4.3], [12.37, -4.34], [12.38, 6.68], [-0.75, 6.69], [-0.75, 7.85], [-7.55, 7.86], [-7.54, 6.7], [-15.87, 6.71]];
const starbucks = (s: Shop) => {
  const roof = 0x8a4d3e, wall: [Made, number] = ['concrete', 0xb79c79], edge = 0x4f4338;
  s.skirt([[-15.89, -4.3], [12.37, -4.34], [12.38, 6.68], [-15.87, 6.71]], 4.25, 5.45, 2, 0.7, roof, edge);
  s.ridge({ axis: 'v', at: -4.15, from: 3, to: 7.86, l: -7.9, r: -0.4, top: 6.3, el: 4.95, roof, wall, edge, end: [0, 0.6] });
  s.ridge({ axis: 'v', at: 1.6, from: -4.9, to: 0, l: -1.7, r: 4.9, top: 6.2, el: 4.95, roof, wall, edge, end: [0.6, 0], low: 3.9 });
  s.front([-7.55, 7.86], [-0.75, 7.86]).pane(0, G.star, 4.4, 2.7, 4, edge, true).sign('STARBUCKS', 0, 4.25, 4.6, 0.6, '#f2f5f1');
  s.front([4.9, -4.9], [-1.7, -4.9]).sign('STARBUCKS', 0, 4.43, 3.7, 0.5, '#f2f5f1'); s.front([12.37, -4.34], [-15.89, -4.3]).pane(-3.36, G.starNorth, 3, 2.6, 2, edge, true).pane(5, G.starNorth + 0.9, 4, 1.8, 3, edge).pane(-10, G.starNorth + 0.9, 3, 1.8, 2, edge);
  const f = s.front([-0.75, 6.69], [12.38, 6.69]); for (const x of [-3.4, 1.9]) f.pane(x, G.star + 0.7, 4, 1.8, 3, edge); s.front([-15.89, -4.3], [-15.87, 6.71]).pane(0, G.star + 0.7, 5, 1.8, 4, edge);
};

// ---- Christy Sports: eight sides with a skirt of roof, three raised doorways.
const CHRISTY: P2[] = [[-15, -12.5], [-19.3, -9.2], [-20.2, 3.1], [-13.4, 10.9], [-6.4, 11.5], [1.7, 5], [5.7, 1.7], [6.4, -6.6], [2.6, -11.2], [-12.6, -13.3]];
const christy = (s: Shop) => {
  const roof = 0xa8937d, wall: [Made, number] = ['concrete', 0xc4ad8b], edge = 0x7b3a2c, blue = '#223a5c';
  s.skirt(CHRISTY, 4.2, 5.4, 2.4, 0.7, roof, edge);
  const door = (a: P2, b: P2, top: number, ground: number, name: boolean) => {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.9, u = (a[0] + b[0]) / 2, v = (a[1] + b[1]) / 2, k = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    s.turned(u, v, k, () => {
      s.ridge({ axis: 'v', at: 0, from: -3.4, to: 0.3, l: -w / 2, r: w / 2, top, el: top - 0.8, roof, wall, low: -1.6, edge, over: 0.35, end: [0, 0.35] });
      const f = s.front([-w / 2, 0.3], [w / 2, 0.3]).pane(0, ground, w - 2.2, 2.7, 4, 0x3a3733, true); for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) f.board('ashlar', 0x94816d, x, -1.6, 0.8, 5.2, 0.14); if (name) f.sign('CHRISTY SPORTS', 0, 4.35, w - 1.2, 0.46, blue);
    });
  };
  door([-0.9, 9.3], [2.8, 6.3], 6.7, 0.15, true); door([-21.08, -5.16], [-21.44, -0.62], 6.9, -0.72, true); door([-3.9, -13.7], [-8.8, -14.1], 6.8, 0.25, false);
};

// ---- Wildhorse Cinema: the raised portals over both entrances, whose names hang on the walls of the map.
const CINEMA: P2[] = [[12.09, 24.02], [12.08, 24.89], [5.74, 24.88], [5.75, 24.01], [-5.21, 23.99], [-5.15, 8.69], [-2.84, 8.68], [-2.83, 6.52], [-5.14, 6.52], [-5.04, -17.53], [24.32, -17.47], [24.22, 7.45], [26.02, 7.45], [25.95, 24.04], [24.14, 24.05], [24.13, 25.53], [20.53, 25.52], [20.53, 24.04]];
const cinema = (s: Shop) => {
  const wall: [Made, number] = ['concrete', 0xbd9f7a], red = 0x8b3a2b;
  s.ridge({ axis: 'v', at: 8.2, from: -17.45, to: -12, l: 2.6, r: 13.8, top: 10.7, el: 9.2, roof: red, wall, low: 6.4, edge: red, over: 0.5, end: [0.7, 0] });
  s.ridge({ axis: 'v', at: 8.9, from: 19, to: 24.9, l: 5.75, r: 12.1, top: 10.6, el: 9.4, roof: red, wall, low: 6.4, edge: red, over: 0.5, end: [0, 0.7] });
  const n = s.front([24.32, -17.47], [-5.04, -17.53]), b = s.front([5.74, 24.89], [12.08, 24.89]);
  n.board('paint', red, 1.44, 3.7, 9.4, 0.3, 1.8).pane(1.44, G.cinema, 7.6, 3, 6, 0x3a3733, true);
  b.cover('ashlar', 0x8f7c69, 0, 6.3, -1.8, 3.65).board('paint', red, 0, 3.6, 6.2, 0.28, 1.4).pane(0, G.back, 4.6, 2.8, 4, 0x3a3733, true, COVER);
};

// ---- ACE Hardware and the laundromat: raised gables over the entrances of the long building.
const CURVE: P2[] = [[18.93, -18.69], [18.96, -22.82], [25.69, -22.78], [25.68, -22.02], [48.2, -21.87], [48.09, -7.56], [45.67, -7.58], [45.64, -4.2], [49, -4.19], [48.82, 19.23], [45.47, 19.2], [45.43, 23.89], [22.27, 23.74], [22.22, 29.94], [13.07, 29.87], [13.12, 23.68], [-10.05, 23.52], [-9.98, 13.72], [-22.37, 13.65], [-22.25, -2.54], [-23.98, -4.3], [-29.37, 1.01], [-29.46, 13.13], [-61.25, 12.92], [-67.04, 16.51], [-70.54, 15.55], [-75.7, 7.25], [-75.03, 3.69], [-76.94, 0.62], [-66.18, -6.06], [-64.27, -3], [-61.1, -2.97], [-61.09, -5.38], [-52.07, -5.33], [-52.09, -2.92], [-46.77, -2.88], [-46.75, -5.87], [-36.41, -5.81], [-36.43, -2.82], [-34.56, -2.8], [-28.83, -8.44], [-29.97, -9.6], [-23.3, -16.16], [-22.15, -15.01], [-13.35, -14.94], [-13.27, -25.44], [-4.26, -25.38], [-4.25, -26.44], [12.55, -26.33], [12.49, -18.73]];
const curve = (s: Shop) => {
  const wall: [Made, number] = ['concrete', 0xb8a68c], roof = 0xa3927c, edge = 0x5f5247;
  s.ridge({ axis: 'v', at: 22.33, from: -22.72, to: -13, l: 18.95, r: 25.7, top: 11.6, el: 10, roof, wall, low: 6, edge, over: 0.7, end: [0.7, 0.3] });
  s.ridge({ axis: 'v', at: 4.15, from: -26.3, to: -18, l: -0.6, r: 8.9, top: 10.6, el: 8.9, roof, wall, low: 6, edge, over: 0.7, end: [0.7, 0.3] });
  s.front([25.69, -22.8], [18.96, -22.8]).pane(0, G.ace, 5.2, 3.1, 4, 0x3a3733, true, 0.15).board('paint', edge, 0, 3.9, 6.8, 0.26, 0.6);
  s.front([-13.35, -14.98], [-22.15, -14.98]).cover('concrete', 0xa08c70, 0, 8.7, -1.2, 3.6).pane(0, G.wash, 2.2, 2.6, 2, 0x3a3733, true, COVER).pane(-2.7, G.wash + 0.6, 2.4, 2, 2, 0x3a3733, false, COVER).pane(2.7, G.wash + 0.6, 2.4, 2, 2, 0x3a3733, false, COVER);
};

// ---- Orange Peel Bikes: the north end of the block has one big green metal roof, a narrow wing runs south to a new house of five floors.
const PEEL: P2[] = [[-19.9, 31], [-6.2, 31], [-6.3, 17.7], [-21.7, 17.7], [-21.7, -0.6], [3.2, -0.6], [3.2, 4.7], [10.9, 4.7], [11, 55.3], [6.9, 55.3], [7, 70.9], [11, 70.9], [11, 83.5], [-6.2, 83.5], [-6.2, 82.1], [-23.1, 82], [-23.1, 72.2], [-21, 72.2], [-21, 55.2], [-23.1, 55.2], [-23.2, 44.7], [-19.8, 44.7]];
const orange = (s: Shop) => {
  const roof = 0x5b786b, wall: [Made, number] = ['wood', 0x9b7a5a], edge = 0x3b4f42, low = 7.6, tall: P2[] = [[-23.1, 44.75], [-1.9, 44.75], [-1.9, 60], [10.95, 60], [10.95, 83.45], [-6.2, 83.45], [-6.2, 82.05], [-23.1, 81.95]];
  s.ridge({ axis: 'v', at: -11.4, from: -0.55, to: 17.65, l: -21.7, r: 3.2, top: 11, el: 8.5, er: 8.05, low, roof, wall, edge, over: 0.8 });
  s.sheet('slate', roof, [[2.6, 8.3, 4.1], [11.6, 7.75, 4.1], [11.6, 7.75, 18.3], [2.6, 8.3, 18.3]], 0.2);
  s.ridge({ axis: 'v', at: -4.6, from: 17, to: 45, l: -7.9, r: -1.6, top: 9.7, el: 8.9, low: -1.5, roof, wall, edge, end: [0, 0] });
  const f = s.front([3.2, -0.62], [-21.7, -0.62]); f.pane(-1.2, 8.5, 5, 1.2, 5, edge).cover('brick', 0x85604b, -9.1, 6, -1.6, 2.15).pane(-9.1, G.peel, 2.4, 2.45, 2, edge, true, COVER);
  s.extra(new Facade().ring(tall, low, 16.5, { style: 'modern', colour: 0xa79a88, bay: 3.2, floor: 2.95, above: true, seed: 0.41 }).mesh()).put('concrete', prism(moved(tall, 0.12), 16.4, 16.75, 0x5b564e), prism(moved(tall, -0.4), 16.5, 16.8, 0x8f8c86));
};

// ---- Hospital: only the entrance and the roofs above it. The house of the map is a long flat one.
const hospital = (s: Shop) => {
  const roof = 0x56695c, timber = 0x7c3f2b, sand = 0xb0674c, brick = 0xb5876f, dark = 0x8f6552, edge = 0x3f3d39, shade = 0x1d1815;
  // The hall behind the porch, with its low hipped roof.
  s.put('brick', prism(rect(9.4, 10.6, 2.6, 5.6), 2, 7.2, brick)).hip(2.6, 5.6, 9.4, 10.6, 7.3, 8.8, 0.9, roof, edge).block('paint', edge, 2, 0.75, 2, 2.6, 8.35, 5.6).block('paint', edge, 2.7, 0.12, 2.7, 2.6, 9.1, 5.6); for (const y of [5.7, 6.4]) s.put('brick', prism(rect(9.5, 10.7, 2.6, 5.6), y, y + 0.2, dark));
  // Follow the bend of the window wall, set back just behind the glass.
  s.upper([[10.9, -26.6], [8.53, -18.15], [7, -8.3], [7.9, -8.21], [6.95, 1.73], [6.8, 9.23], [7.89, 18.33], [6.85, 18.75], [8.43, 27.37], [-8, 27.4], [-8, -26.6]], 5.45, 'brick', 0xa27660, edge, 0x8f8c86, 1.5);
  // A projecting brick course at the join with the window wall.
  const bend: P2 = [8.67, -18.16];
  s.front([7.15, -8.31], bend).board('brick', dark, 0, 3.64, 10, 0.22, 0.38, -0.25);
  s.front(bend, [11.09, -26.88]).board('brick', dark, 0, 3.64, 9.09, 0.22, 0.38, -0.25);
  // The porch reaches fifteen metres out to the drive: sandstone piers, timber beams, a shingle roof.
  s.ridge({ axis: 'u', at: 5.5, from: 7.2, to: 22.2, l: 0.9, r: 10.1, top: 5.75, el: 4.5, roof, edge: timber, over: 0.8, end: [0, 1.1] });
  for (const u of [9.4, 15.6, 22.4]) { s.truss('u', 5.5, u, 4.5, 5.45, 4.05, timber, 0.3); for (const v of [1.1, 9.9]) s.block('ashlar', sand, 1.45, 4.7, 1.45, u, -1.6, v).block('ashlar', 0xc28a70, 1.65, 0.14, 1.65, u, 3.1, v).block('wood', timber, 0.42, 0.95, 0.42, u, 3.2, v); }
  for (const v of [1.1, 9.9]) s.block('wood', timber, 15.4, 0.36, 0.34, 15, 3.95, v);
  // On the map the porch is a closed block. Dark sides make it the shade under a roof, and the arch of the doors shines out of it.
  const arch = (w: number, h: number) => { const a = new THREE.Shape(); a.moveTo(-w / 2, 0); a.lineTo(-w / 2, h - w / 2); a.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); a.lineTo(w / 2, 0); a.closePath(); return a; };
  // Set the frame inside the outer piers, clear of the shop lamps on the map wall.
  const door = 22.55, end = s.front([door, 9.29], [door, 1.79]);
  end.board('paint', shade, 0, -1.4, 7.6, 5.3, 0.2).board('wood', timber, 0, 3.75, 8.8, 0.3, 0.3);
  end.shape('wood', timber, arch(3.8, 3.5), 0, -0.05, 0.25).shape('glass', 0x7d9096, arch(3.45, 3.32), 0, -0.05, 0.28);
  s.room(new THREE.ExtrudeGeometry(arch(3.3, 3.2), { depth: 0.02, bevelEnabled: false }).rotateY(Math.PI / 2).translate(door + 0.29, 0, 5.54));
  for (const x of [-0.85, 0, 0.85]) end.board('wood', timber, x, -0.05, 0.09, x ? 2.35 : 3.36, 0.33);
  end.board('wood', timber, 0, 2.2, 3.5, 0.11, 0.33);
  for (const side of [s.front([7, 9.32], [22.1, 9.32]), s.front([22.1, 1.74], [7, 1.74])]) { side.board('paint', shade, 0, -1.4, 15, 5.3, 0.2); for (const x of [-4.5, 0, 4.5]) side.pane(x, 0.5, 2.6, 1.9, 3, 0x3f3d39, false, 0.1); }
  // Right of the porch the name, in two lines above two windows.
  const f = s.front([6.95, 1.7], [7.9, -8.21]); f.board('brick', brick, 0, -1.5, 9.8, 6.6, 0.62).board('ashlar', sand, 0, -1.5, 9.9, 2.3, 0.7); for (const y of [2.5, 5]) f.board('brick', dark, 0, y, 9.9, 0.2, 0.66);
  for (const x of [-1.7, 1.7]) f.pane(x, 1, 1.9, 1.5, 2, edge, false, 0.5); f.sign('YAMPA VALLEY', 0, 4.05, 4.4, 0.44, '#eef1f2', 0.63).sign('MEDICAL CENTER', 0, 3.3, 5.1, 0.44, '#eef1f2', 0.63);
  // The big square lantern and the gables farther back.
  s.put('brick', prism(rect(16.4, 16.4, -16.9, 5.75), 3, 7.2, brick)).put('glass', prism(rect(16, 16, -16.9, 5.75), 7.1, 8.4, 0x55676c)).hip(-16.9, 5.75, 16.4, 16.4, 8.5, 11.4, 1.1, roof, edge).block('paint', edge, 2.6, 0.8, 2.6, -16.9, 10.95, 5.75).block('paint', edge, 3.4, 0.14, 3.4, -16.9, 11.75, 5.75);
  s.turned(0.4, 37, -12, () => { s.ridge({ axis: 'u', at: 0, from: -8, to: 8, l: -7.4, r: 7.4, top: 9.4, el: 6.8, roof, wall: ['brick', brick], low: 2, edge }); s.front([8, 7.4], [8, -7.4]).pane(0, 6.1, 5, 1.5, 5, edge); });
  s.turned(-23.2, -14.6, -12, () => { s.ridge({ axis: 'u', at: 0, from: -5, to: 5, l: -4.4, r: 4.4, top: 9.7, el: 8, roof, wall: ['brick', brick], low: 3, edge }); });
};

/** Ground in front of the doors over the level of the walls, read in the game. */
const G = { safeway: -0.85, west: -0.95, city: 0.15, walmart: 0.5, walgreens: -0.55, post: -1.15, ski: -0.25, ore: -0.3, alpine: -0.4, star: -0.65, starNorth: 0.2, cinema: 0.5, back: -1.1, ace: 0.45, wash: 0.05, peel: -0.55 };

export default [
  shop('Safeway, porch and gables', 40.4658, -106.8242, 0, 270, SAFEWAY, safeway),
  shop('City Market, portals', 40.4629, -106.8215, 4.76, 184.76, CITY, cityMarket),
  shop('Walmart, portal', 40.462, -106.823, 95.55, 95.55, WALMART, walmart),
  shop('Walgreens, corner', 40.46575, -106.8266, 0, 222, WALGREENS, walgreens, [-5, -0.4, 4.2, 8.6].map((u): P2 => [u, 15.5]), 0.5),
  shop('Post office, roof', 40.48333, -106.82825, 38.24, 218.24, POST, postOffice, [-5.6, 0.2, 6, 11.8].map((u): P2 => [u, 22.9]), 0.75),
  shop('Ski Haus, roof', 40.46494, -106.82512, 44.55, 224.55, SKI, skiHaus, [-7.6, -2.6, 3, 8].map((u): P2 => [u, 17.6]), 0.8, 0, true),
  shop('Ore House, roof', 40.46425, -106.8236, -24.15, 245.85, ORE, oreHouse),
  shop('Alpine Bank, roof', 40.4619, -106.8204, -40.59, 319.41, ALPINE, alpine),
  shop('Starbucks, roof', 40.46735, -106.82545, -6.06, 173.94, STAR, starbucks),
  shop('Christy Sports, doorways', 40.4618, -106.8216, 0, 141, CHRISTY, christy),
  shop('Wildhorse Cinema, portals', 40.4587, -106.8199, 31.9, 31.9, CINEMA, cinema),
  shop('ACE Hardware, gables', 40.5017, -106.8586, 12.5, 12.5, CURVE, curve),
  shop('Orange Peel Bikes, roof', 40.50094, -106.8565, -29.6, 330.4, PEEL, orange),
  shop('Hospital, entrance', 40.4631, -106.8148, 57, 147, [[24, 5.5], [26, 1], [26, 10]], hospital, [9.4, 15.6, 22.4].flatMap((u): P2[] => [[u, 1.1], [u, 9.9]]), 1.45),
];
