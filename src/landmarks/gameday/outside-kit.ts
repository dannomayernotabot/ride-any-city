import * as THREE from 'three';
import { back, DRIFT, DRIFTED, moving } from '../../scene/film/marks';
import { world } from '../../scene/materials';
import type { P3 } from '../kit';
import type { Pic } from './outside-print';
import { TEMPO } from './types';

// Tents, carts, tables and flags are sewn into a few large meshes. Each point brings its colour, what it is made of, how much of
// a lamp falls on it at night and how loosely it hangs in the wind.

/** What things are made of. The shader below has the same numbers. hall: a bright room behind a gate. lid: cloth over a lamp. */
export const OF = { paint: 0, cloth: 1, metal: 2, print: 3, bulb: 4, sign: 5, coal: 6, shiny: 7, rubber: 8, hall: 9, wood: 10, lid: 11, food: 12 } as const;
export type Of = keyof typeof OF;

const ink = new THREE.Color(), PI2 = Math.PI * 2;
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Collects shapes. at() says where the next ones stand; their own measures are x to the right, y up and -z to the front. */
export class Stuff {
  private pos: Float32Array; private nor: Int8Array; private tint: Uint8Array; private more: Uint8Array; private uv: Uint16Array; private index: Uint32Array;
  n = 0; private m = 0; private x = 0; private y = 0; private z = 0; private c = 1; private s = 0;
  /** Where things stand and with which point each begins, so that they can follow the ground when it gets known better. */
  readonly feet: { x: number; z: number; y: number; from: number }[] = [];
  /** How much of a lamp there is, how loose it hangs, and when it flutters: 0 to 1. For copies: loose is the number of the kind in 255ths, phase 1 a drumstick or 0.5 a cloth, stir how far it goes. */ lamp = 0; loose = 0; phase = 0; stir = 0;
  private r = 1; private g = 1; private b = 1; private of = 0; private mesh?: THREE.Mesh;
  constructor(most: number, private ground: (x: number, z: number) => number) {
    this.pos = new Float32Array(most * 3); this.nor = new Int8Array(most * 4); this.tint = new Uint8Array(most * 4); this.more = new Uint8Array(most * 4); this.uv = new Uint16Array(most * 2); this.index = new Uint32Array(most * 3);
  }
  /** The next thing stands here and faces yaw. up: on top of something. */
  at(x: number, z: number, yaw = 0, up = 0): this {
    const y = this.ground(x, z); this.feet.push({ x, z, y, from: this.n }); this.lamp = this.loose = 0; this.phase = Math.abs(x * 0.37 + z * 0.23) % 1;
    this.x = x; this.y = y + up; this.z = z; this.c = Math.cos(yaw); this.s = Math.sin(yaw); return this;
  }
  /** Goes on beside the thing, turned with it. */
  by(x: number, y: number, z: number, yaw: number, work: () => void) {
    const { x: a, y: b, z: d, c, s } = this; this.x = a + c * x - s * z; this.y = b + y; this.z = d + s * x + c * z; this.c = c * Math.cos(yaw) - s * Math.sin(yaw); this.s = s * Math.cos(yaw) + c * Math.sin(yaw);
    work(); this.x = a; this.y = b; this.z = d; this.c = c; this.s = s;
  }
  dye(colour: number, of: Of = 'paint'): this { ink.setHex(colour); this.r = Math.sqrt(ink.r) * 255; this.g = Math.sqrt(ink.g) * 255; this.b = Math.sqrt(ink.b) * 255; this.of = OF[of]; return this; }
  private grow() {
    const more = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array | Uint32Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(Math.ceil(a.length * 1.5)); b.set(a); return b; };
    this.pos = more(this.pos); this.nor = more(this.nor); this.tint = more(this.tint); this.more = more(this.more); this.uv = more(this.uv);
  }
  /** One point. shade: darker in corners. */
  point(p: P3, n: P3, u = 0, v = 0, shade = 1, loose = this.loose): number {
    if ((this.n + 1) * 3 > this.pos.length) this.grow();
    const i = this.n++, { c, s } = this, k = Math.sqrt(shade);
    this.pos[i * 3] = this.x + c * p[0] - s * p[2]; this.pos[i * 3 + 1] = this.y + p[1]; this.pos[i * 3 + 2] = this.z + s * p[0] + c * p[2];
    this.nor[i * 4] = (c * n[0] - s * n[2]) * 127; this.nor[i * 4 + 1] = n[1] * 127; this.nor[i * 4 + 2] = (s * n[0] + c * n[2]) * 127;
    this.tint[i * 4] = this.r * k; this.tint[i * 4 + 1] = this.g * k; this.tint[i * 4 + 2] = this.b * k; this.tint[i * 4 + 3] = this.of;
    this.more[i * 4] = this.lamp * 255; this.more[i * 4 + 1] = loose * 255; this.more[i * 4 + 2] = this.phase * 255; this.more[i * 4 + 3] = this.stir * 255;
    this.uv[i * 2] = u * 65535; this.uv[i * 2 + 1] = v * 65535; return i;
  }
  tri(a: number, b: number, c: number) {
    if (this.m + 3 > this.index.length) { const l = new Uint32Array(Math.ceil(this.index.length * 1.5)); l.set(this.index); this.index = l; }
    // Both sides are drawn, and light falls on the one from which the corners run against the clock. So they have to follow the normals.
    const p = this.pos, q = this.nor, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    const wrong = (uy * vz - uz * vy) * (q[a * 4] + q[b * 4] + q[c * 4]) + (uz * vx - ux * vz) * (q[a * 4 + 1] + q[b * 4 + 1] + q[c * 4 + 1]) + (ux * vy - uy * vx) * (q[a * 4 + 2] + q[b * 4 + 2] + q[c * 4 + 2]) < 0;
    this.index[this.m++] = a; this.index[this.m++] = wrong ? c : b; this.index[this.m++] = wrong ? b : c;
  }
  /** Four corners against the clock, seen from the front. pic: a part of the printed sheet, its lower left corner at a. */
  quad(a: P3, b: P3, c: P3, d: P3, pic?: Pic, shade: [number, number, number, number] = [1, 1, 1, 1]) {
    const n = unit(cross(sub(b, a), sub(d, a))), [u0, v0, u1, v1] = pic ?? [0, 0, 0, 0];
    const i = this.point(a, n, u0, v1, shade[0]); this.point(b, n, u1, v1, shade[1]); this.point(c, n, u1, v0, shade[2]); this.point(d, n, u0, v0, shade[3]); this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  /** A box on the height y with its middle at x, z. round: how far its edges are rounded off. low: how bright its foot is. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, round = 0, low = 1) {
    const X = w / 2, Y = h / 2, Z = d / 2, r = Math.min(round, X, Y, Z), my = y + Y, V: number[][] = [];
    // Three points in each corner, one for each side, so that the light runs around the edges.
    for (let i = 0; i < 8; i++) { const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1, c = i & 4 ? 1 : -1, k = b < 0 ? low : 1; V.push([this.point([x + a * X, my + b * (Y - r), z + c * (Z - r)], [a, 0, 0], 0, 0, k), this.point([x + a * (X - r), my + b * Y, z + c * (Z - r)], [0, b, 0], 0, 0, k), this.point([x + a * (X - r), my + b * (Y - r), z + c * Z], [0, 0, c], 0, 0, k)]); }
    const four = (a: number, b: number, c: number, d: number) => { this.tri(a, b, c); this.tri(a, c, d); };
    for (const s of [0, 1]) { const f = (a: number, b: number, c: number, d: number) => (s ? four(a, b, c, d) : four(d, c, b, a)); f(V[s][0], V[2 + s][0], V[6 + s][0], V[4 + s][0]); f(V[s * 2][1], V[4 + s * 2][1], V[5 + s * 2][1], V[1 + s * 2][1]); f(V[s * 4][2], V[1 + s * 4][2], V[3 + s * 4][2], V[2 + s * 4][2]); }
    if (!r) return;
    for (const [i, j, p, q] of [[0, 1, 1, 2], [2, 3, 1, 2], [4, 5, 1, 2], [6, 7, 1, 2], [0, 2, 0, 2], [1, 3, 0, 2], [4, 6, 0, 2], [5, 7, 0, 2], [0, 4, 0, 1], [1, 5, 0, 1], [2, 6, 0, 1], [3, 7, 0, 1]]) four(V[i][p], V[j][p], V[j][q], V[i][q]);
    for (const v of V) this.tri(v[0], v[1], v[2]);
  }
  /** A pipe along points. */
  tube(path: P3[], r: number | ((i: number) => number), n = 6, shade = 1) {
    let u: P3 = [0, 0, 0], before = -1;
    path.forEach((p, j) => {
      const t = unit(sub(path[Math.min(path.length - 1, j + 1)], path[Math.max(0, j - 1)])); if (!j) u = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const s = unit(cross(t, u)); u = cross(s, t);
      const q = typeof r === 'number' ? r : r(j), from = this.n;
      for (let i = 0; i < n; i++) { const a = (i / n) * PI2, c = Math.cos(a), e = Math.sin(a), d: P3 = [u[0] * c + s[0] * e, u[1] * c + s[1] * e, u[2] * c + s[2] * e]; this.point([p[0] + d[0] * q, p[1] + d[1] * q, p[2] + d[2] * q], d, 0, 0, shade); }
      if (before >= 0) for (let i = 0; i < n; i++) { const a = before + i, b = before + ((i + 1) % n), k = from - before; this.tri(a, b, a + k); this.tri(b, b + k, a + k); }
      before = from;
    });
  }
  /** Turned around an upright axis: radius and height from the bottom up. lie: along x instead. */
  turn(x: number, y: number, z: number, line: [number, number][], n = 12, lie = false) {
    for (let j = 1; j < line.length; j++) {
      const [r0, h0] = line[j - 1], [r1, h1] = line[j], l = Math.hypot(r1 - r0, h1 - h0) || 1, a = (h1 - h0) / l, b = -(r1 - r0) / l, from = this.n;
      for (let i = 0; i <= n; i++) { const q = (i / n) * PI2, c = Math.cos(q), s = Math.sin(q); for (const [r, h] of [[r0, h0], [r1, h1]]) this.point(lie ? [x + h, y + r * c, z + r * s] : [x + r * c, y + h, z + r * s], lie ? [b, a * c, a * s] : [a * c, b, a * s]); }
      for (let i = 0; i < n; i++) { const k = from + i * 2; this.tri(k, k + 1, k + 2); this.tri(k + 1, k + 3, k + 2); }
    }
  }
  ball(x: number, y: number, z: number, a: number, b: number, c: number, n = 8, m = 5) {
    const from = this.n; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const p = (j / m) * Math.PI, q = (i / n) * PI2, d: P3 = [Math.sin(p) * Math.cos(q), -Math.cos(p), Math.sin(p) * Math.sin(q)]; this.point([x + d[0] * a, y + d[1] * b, z + d[2] * c], d); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = from + j * (n + 1) + i; this.tri(k, k + n + 1, k + 1); this.tri(k + 1, k + n + 1, k + n + 2); }
  }
  /** A bent sheet: f gives the place for u from left to right and v from the bottom up. loose: how much it flutters there. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => P3, pic?: Pic, shade?: (u: number, v: number) => number, loose?: (u: number, v: number) => number) {
    const from = this.n, e = 1e-3, [u0, v0, u1, v1] = pic ?? [0, 0, 0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, a = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), b = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
      this.point(f(u, v), unit(cross(a, b)), u0 + (u1 - u0) * u, v1 + (v0 - v1) * v, shade?.(u, v) ?? 1, loose?.(u, v) ?? this.loose);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = from + j * (nu + 1) + i, c = a + nu + 1; this.tri(a, a + 1, c + 1); this.tri(a, c + 1, c); }
  }

  /** All of it as one shape. */
  shape(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), { n } = this; this.pos = this.pos.slice(0, n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(this.tint.slice(0, n * 4), 4, true));
    g.setAttribute('more', new THREE.BufferAttribute(this.more.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2, true)); const all = this.index.subarray(0, this.m); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(all) : all.slice(), 1));
    g.computeBoundingSphere(); if (g.boundingSphere) g.boundingSphere.radius += 3; this.nor = this.tint = this.more = this.uv = this.index = new Uint8Array(0) as never; return g;
  }
  done(m: THREE.Material): THREE.Mesh { const o = (this.mesh = new THREE.Mesh(this.shape(), m)); o.castShadow = o.receiveShadow = true; return o; }
  /** Puts everything back on the ground after a finer map has come. */
  *settle(): Generator<void> {
    const { feet, pos } = this; let moved = false;
    for (const [i, f] of feet.entries()) { if (i % 24 === 23) yield; const y = this.ground(f.x, f.z), d = y - f.y, to = i + 1 < feet.length ? feet[i + 1].from : pos.length / 3; if (Math.abs(d) < 0.004) continue; f.y = y; moved = true; for (let k = f.from; k < to; k++) pos[k * 3 + 1] += d; }
    if (moved && this.mesh) this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

const VERTEX = 'attribute vec4 tint, more; varying vec4 vTint; varying vec3 vAt; varying float vLamp;';
/** How far a loose point is from its place at this moment. The wind comes in gusts. */
const WIND = /* glsl */ `uniform float uTime, uWas;
  vec3 blown_(vec3 p, vec4 k, float t) { float a = t * 5.2 - dot(p.xz, vec2(1.9, 1.3)) + k.z * 40., g = .6 + .4 * sin(t * .53 + p.x * .02), l = k.y * k.y * g; return vec3(.62 * sin(a) + .25 * sin(a * 1.9 + p.y * 2.), .2 * sin(a * 1.3 + p.y * 3.) - .1, .62 * cos(a * .87 + 1.) + .25 * sin(a * 2.3)) * l; }`;
const FRAGMENT = /* glsl */ `
  varying vec4 vTint; varying vec3 vAt; varying float vLamp; uniform float uTime, uNight; uniform vec3 uSun, uSunColour;
  float n_(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
  float noise_(vec2 p) { vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(n_(p), n_(p + vec2(1., 0.)), f.x), mix(n_(p + vec2(0., 1.)), n_(p + 1.), f.x), f.y); }`;
const LOOK = /* glsl */ `
  float of_ = floor(vTint.a * 255. + .5), rough_ = .55, metal_ = 0., rise_ = 0., away_ = length(vViewPosition), near_ = clamp(1.3 - away_ / 15., 0., 1.); vec3 c_ = vTint.rgb * vTint.rgb, glow_ = vec3(0.);
  vec2 at_ = vec2(vAt.x * .8 + vAt.z * .6, vAt.y + (vAt.z * .8 - vAt.x * .6) * .5); bool pic_ = of_ == 3. || of_ == 5. || of_ == 9.; vec4 texel = texture2D(map, vMapUv); if (pic_) c_ *= texel.rgb;
  if (of_ == 1. || of_ == 3. || of_ == 11.) { rough_ = .93; rise_ = .012 * noise_(at_ * 5.) + .004 * noise_(at_ * 17.) * near_; c_ *= .94 + .1 * noise_(at_ * 190.) * near_; }
  else if (of_ == 2.) { rough_ = .3 + .14 * noise_(at_ * 9.); metal_ = .85; }
  else if (of_ == 7.) rough_ = .2;
  else if (of_ == 8.) { rough_ = .95; c_ *= .9 + .2 * noise_(at_ * 60.) * near_; }
  else if (of_ == 10.) { rough_ = .7; c_ *= .78 + .3 * noise_(at_ * vec2(6., 60.)) + .1 * noise_(at_ * 31.); }
  else if (of_ == 12.) { rough_ = .38; c_ *= .75 + .5 * noise_(at_ * 70.); rise_ = .004 * noise_(at_ * 70.) * near_; }
  else if (of_ == 0.) c_ *= .95 + .07 * noise_(at_ * 3.);
  // Lamps under the tents, bulbs, bright boards and what glows in a grill.
  vec3 warm_ = vec3(1., .74, .46);
  glow_ += c_ * warm_ * vLamp * vLamp * uNight * (of_ == 11. ? .55 : of_ == 2. ? .18 : .8);
  if (of_ == 4.) glow_ += c_ * (.25 + 7. * uNight); else if (of_ == 5.) glow_ += c_ * (.12 + 1.1 * uNight); else if (of_ == 9.) glow_ += c_ * mix(2.1, .95, uNight); else if (of_ == 6.) glow_ += vec3(3., .55, .06) * (.25 + .75 * noise_(vAt.xz * 26. + uTime * .7)) * (.5 + .5 * noise_(vec2(uTime * 2.3, 4.)));
  diffuseColor.rgb = c_;`;
const BUMP = /* glsl */ `
  if (away_ < 22. && rise_ != 0.) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(rise_) * r1 + dFdy(rise_) * r2)); }`;
/** Thin cloth lets the sun through, if the sun gets there. */
const THROUGH = /* glsl */ `
  if (of_ == 1. || of_ == 3. || of_ == 11.) outgoingLight += diffuseColor.rgb * uSunColour * .2 * max(0., -dot(litTurn, uSun)) * smoothstep(-.6, .6, litAt.y - lxShaded(litAt.xz));
  #include <opaque_fragment>`;

/** still: for what stands. wind: for flags. copies: for things that somebody carries, see Many. kinds: such a copy shows only the points whose loose says so. */
export function stuff(map: THREE.Texture, what: 'still' | 'wind' | 'copies'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, envMapIntensity: 0.7 }); if (what !== 'still') moving(m);
  const own = { uTime: world.time, uWas: world.was, uNight: world.night, uSun: world.sun, uSunColour: world.sunColour, ...(what === 'still' ? {} : back) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    const move = what === 'wind' ? `vec3 go_ = blown_(position, more, uTime), moved_ = go_ - blown_(position, more, uWas); transformed += go_;` : what === 'copies' ? `if (abs(more.y * 255. - go.x) > .5) transformed = vec3(0.); if (more.z > .5) { float w_ = sin(uTime * (more.z > .8 ? ${((TEMPO / 30) * Math.PI * 2).toFixed(3)} : 9.) + position.x * 3. + go.y) * go.z; transformed += (more.z > .8 ? vec3(0., .085, 0.) : vec3(.12, .05, .3)) * w_ * more.w; } ${DRIFTED}` : '';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX} ${what === 'wind' ? WIND : what === 'copies' ? `uniform float uTime; attribute vec3 go; ${DRIFT}` : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvTint = tint; vAt = position; vLamp = more.x; ${move}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT}`).replace('#include <map_fragment>', LOOK).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal_;')
      .replace('#include <normal_fragment_maps>', BUMP).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow_;').replace('#include <opaque_fragment>', THROUGH);
  };
  m.customProgramCacheKey = () => `gameday-stuff-${what}`; return m;
}

/** Light and dark on the ground: the shade under whatever stands there, and at night the light of the lamps around it. Both work on what is already drawn. */
export class Floor {
  private pos: number[] = []; private at: number[] = []; private tone: number[] = []; private index: number[] = []; private mesh?: THREE.Mesh;
  /** Where lamps are, how far they reach and how bright they are. */ readonly lamps: [number, number, number, number][] = [];
  constructor(private ground: (x: number, z: number) => number) {}
  private lay(x: number, z: number, yaw: number, w: number, d: number, n: number, tone: [number, number, number, number]) {
    const from = this.pos.length / 3, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, a = (u * w) / 2, b = (v * d) / 2, px = x + c * a - s * b, pz = z + s * a + c * b; this.pos.push(px, this.ground(px, pz) + 0.03, pz); this.at.push(u, v); this.tone.push(...tone); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = from + j * (n + 1) + i, b = a + n + 1; this.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  dark(x: number, z: number, yaw: number, w: number, d: number, much: number) { this.lay(x, z, yaw, w * 1.25, d * 1.25, w > 2.5 ? 3 : 1, [0, 0, 0, much]); }
  /** r: how far the light gets. colour: warm, if nobody says otherwise. */
  glow(x: number, z: number, r: number, much: number, colour = 0xffc27a) { this.lamps.push([x, z, r, much]); ink.setHex(colour); this.lay(x, z, 0, r * 2, r * 2, 6, [ink.r * much, ink.g * much, ink.b * much, 0]); }
  done(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(this.at, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(this.tone, 4)); g.setIndex(this.index);
    const m = new THREE.ShaderMaterial({
      uniforms: { uNight: world.night }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec2 at; attribute vec4 tone; varying vec2 q; varying vec4 vTone; void main() { q = at; vTone = tone; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 q; varying vec4 vTone; uniform float uNight; void main() { vec2 a = 1. - smoothstep(vec2(.5), vec2(1.), abs(q)); float r = max(0., 1. - dot(q, q)); gl_FragColor = vec4(vTone.rgb * vec3(1., 1.2, 1.75) * r * r * uNight * 5., a.x * a.y * vTone.a); }',
    });
    return (this.mesh = new THREE.Mesh(g, m));
  }
  *settle(): Generator<void> { const a = this.mesh?.geometry.attributes.position as THREE.BufferAttribute | undefined; if (!a) return; for (let i = 0; i < a.count; i++) { a.setY(i, this.ground(a.getX(i), a.getZ(i)) + 0.03); if (i % 100 === 99) yield; } a.needsUpdate = true; }
}
