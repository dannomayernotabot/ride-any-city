import * as THREE from 'three';
import { frost } from './snow';
import type { World } from '../world';
import { Many } from './many';
import { patch } from './materials';
import { soils } from './textures';

/** How far away each kind is still drawn, in metres, and how many at once. */
const REACH = [150, 150, 150, 220], MOST = [900, 900, 900, 260], FAR = 220;
const chance = (x: number, y: number, z: number, s: number) => { const v = Math.sin(x * 12.99 + y * 78.23 + z * 37.72 + s * 9.1) * 43758.5453; return v - Math.floor(v); };
/** Smooth chance in space. */
function lumps(x: number, y: number, z: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  let sum = 0;
  for (let c = 0; c < 8; c++) sum += chance(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2), s) * (c & 1 ? u : 1 - u) * (c & 2 ? v : 1 - v) * (c & 4 ? w : 1 - w);
  return sum;
}
/** A block of broken rock, about one metre to each side of its middle: a ball that has lost a dozen flat pieces. */
function rock(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, d = new THREE.Vector3();
  const cuts = Array.from({ length: 15 }, (_, i) => { const a = chance(i, 1, 2, seed) * 6.283, h = chance(i, 3, 4, seed) * 2 - 1, r = Math.sqrt(1 - h * h); return [new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r), 0.5 + 0.34 * chance(i, 5, 6, seed)] as const; });
  // Every triangle belongs to one of the flat pieces and looks its way, so that edges stay sharp.
  const nor = new Float32Array(p.count * 3), face = new THREE.Vector3(), mid = new THREE.Vector3(), at = (v: THREE.Vector3) => { let l = 1, best = v; for (const [n, far] of cuts) { const k = v.dot(n); if (k > 0.05 && far / k < l) { l = far / k; best = n; } } return [l, best] as const; };
  for (let i = 0; i < p.count; i += 3) {
    mid.set(0, 0, 0); for (let k = 0; k < 3; k++) mid.add(d.fromBufferAttribute(p, i + k)); face.copy(at(mid.normalize())[1]);
    for (let k = 0; k < 3; k++) {
      d.fromBufferAttribute(p, i + k).normalize(); const l = at(d)[0] * (0.95 + 0.07 * lumps(d.x * 3, d.y * 3, d.z * 3, seed) + 0.07 * lumps(d.x * 8, d.y * 8, d.z * 8, seed + 3));
      mid.set(face.x / 1.25, face.y / 0.74, face.z).addScaledVector(d, 0.16).normalize().toArray(nor, (i + k) * 3); p.setXYZ(i + k, d.x * l * 1.25, d.y * l * 0.74, d.z * l);
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.deleteAttribute('uv');
  return g;
}
/** A log without bark that has been in the sea: bent a little, thinner towards one end, broken at both. Four metres long, along x. */
function log(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.17, 0.25, 4, 14, 14).rotateZ(Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, y), c = Math.cos(a), s = Math.sin(a);
    const end = Math.abs(x) > 1.95 ? 0.14 * (chance(Math.round(a * 4), 0, 0, x > 0 ? 1 : 2) - 0.5) : 0, k = 1 + 0.16 * (lumps(x * 1.3, c * 2 + 5, s * 2 + 5, 3) - 0.5) + 0.12 * (lumps(x * 0.4 + 7, c * 5 + 9, s * 5 + 9, 5) - 0.5);
    p.setXYZ(i, x + end, y * k + 0.2 + 0.05 * Math.sin(x * 1.1), z * k + 0.09 * Math.sin(x * 0.9 + 1));
  }
  return smooth(g);
}
/** Where corners of several triangles meet they get one slope. */
function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position, idx = g.index ? [...g.index.array] : [...Array(p.count).keys()], at = new Map<string, number[]>(), sum = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 500)).join(), l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]).sub(a); c.fromBufferAttribute(p, idx[i + 2]).sub(a); b.cross(c);
    for (let k = 0; k < 3; k++) { const o = idx[i + k] * 3; sum[o] += b.x; sum[o + 1] += b.y; sum[o + 2] += b.z; }
  }
  for (const l of at.values()) { a.set(0, 0, 0); for (const i of l) { a.x += sum[i * 3]; a.y += sum[i * 3 + 1]; a.z += sum[i * 3 + 2]; } a.normalize(); for (const i of l) a.toArray(sum, i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(sum, 3)); g.deleteAttribute('uv');
  return g;
}

/** Bleached grey wood with long cracks, and rings at the ends. */
const WOOD = /* glsl */ `
  float sRough = mix(.82, .45, uWet), sMetal = 0.; vec3 sGlow = vec3(0.); float a = atan(vOwn.z, vOwn.y - .2), lie = vOwn.x, me = vTone.x * 50., fine = 1. - smoothstep(8., 40., length(vViewPosition)), end_ = smoothstep(.75, .95, abs(normalize(cross(dFdx(vOwn), dFdy(vOwn))).x));
  float grain = vnoise(vec2(lie * 1.6, a * 9. + me)) * .6 + vnoise(vec2(lie * 5., a * 31. + me)) * .4, crack = smoothstep(.62, .7, vnoise(vec2(lie * .9, a * 13. + me * 2.))) * fine;
  vec3 c = mix(vec3(.27, .235, .19), vec3(.43, .4, .35), grain) * (.72 + .4 * vTone.x); c = mix(c, vec3(.17, .105, .06), smoothstep(.55, .8, vnoise(vec2(lie * .8, a * 1.6) + me)) * .6); c *= 1. - .72 * crack;
  c = mix(c, vec3(.3, .24, .17) * (.75 + .3 * sin(length(vOwn.yz - vec2(.2, 0.)) * 190.)), end_ * .8); c = mix(c, vec3(.05, .07, .02), .5 * smoothstep(.2, .9, vTurned.y) * smoothstep(.6, .75, vnoise(vAt.xz * 1.9))); c *= mix(.45, 1., smoothstep(.0, .16, vOwn.y));
  sTilt = vec3(0., cos(a), sin(a)) * (vnoise(vec2(lie * 1.6, a * 9. + me + .3)) - vnoise(vec2(lie * 1.6, a * 9. + me - .3))) * .8 * fine; diffuseColor.rgb = c * mix(1., .55, uWet);`;
/** Grey and brownish rock with lichen, moss on top and weed where the tide reaches. */
const ROCK = /* glsl */ `
  float sMetal = 0.; vec3 sGlow = vec3(0.), w = pow(abs(vTurned), vec3(4.)); w /= w.x + w.y + w.z; float close_ = 1. - smoothstep(30., 90., length(vViewPosition)); vec3 rel = vec3(0.); vec2 uv[3] = vec2[3](vOwn.zy, vOwn.xz, vOwn.xy);
  for (int i = 0; i < 3; i++) if (w[i] > .02) { vec2 q = uv[i] / 1.5 + vTone.x * 7.; rel += w[i] * texture(uSoilC, vec3(q, 1.)).rgb / uSoilMean[1]; vec2 s = (texture(uSoilN, vec3(q, 1.)).xy * 2. - 1.) * w[i]; sTilt += i == 0 ? vec3(0., s.y, s.x) : i == 1 ? vec3(s.x, 0., s.y) : vec3(s.x, s.y, 0.); }
  vec3 c = mix(vec3(.2, .2, .195), vec3(.31, .29, .26), step(.62, vTone.x)) * (.7 + .5 * fract(vTone.x * 7.)) * mix(vec3(1.), pow(rel, vec3(2.2)), .9 * close_) * (.72 + .5 * vnoise(vOwn.xz * 3. + vOwn.y * 4.)); sTilt *= 1.1 * close_;
  c = mix(c, vec3(.33, .33, .26), .5 * smoothstep(.62, .7, vnoise(vOwn.xz * 7. + vOwn.y * 5. + 30.))); c = mix(c, vec3(.05, .068, .02) * (.7 + .5 * rel.g), .6 * smoothstep(.72, .86, vnoise(vAt.xz * 1.1) * .6 + .4 * vTurned.y + .1 * vnoise(vAt.xz * 7.)));
  float tide = 1. - smoothstep(.12, .42, vTide + .2 * vnoise(vAt.xz * 2.)); c = mix(c, vec3(.03, .034, .02) * (.7 + .6 * rel.g), .8 * tide); float sRough = mix(mix(.85, .45, uWet), .35, tide); diffuseColor.rgb = c * mix(1., .55, uWet);`;

const SHAPES: THREE.BufferGeometry[] = [];

/** What lies along the shores: broken rock and driftwood. */
export class Strewn {
  readonly group = new THREE.Group();
  private kinds: Many[];
  private last = new THREE.Vector3(1e9, 0, 0); private seen = -1;
  constructor(private world: World) {
    const skin = (key: string, look: string) => patch(new THREE.MeshStandardMaterial({ envMapIntensity: 0.4 }), key, [
      'varying vec3 vAt, vOwn, vTurned, vTone; varying float vTide; attribute vec3 own;',
      'vAt = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vOwn = position * length(instanceMatrix[1].xyz); vTurned = normalize(mat3(instanceMatrix) * normal); vTone = own; vTide = vAt.y - own.y;',
    ], ['varying vec3 vAt, vOwn, vTurned, vTone; varying float vTide; uniform sampler2DArray uSoilC, uSoilN; uniform vec3 uSoilMean[9]; vec3 sTilt = vec3(0.);', look, 'normal = normalize(normal + (viewMatrix * vec4(sTilt, 0.)).xyz);'], undefined, soils);
    if (!SHAPES.length) SHAPES.push(rock(3), rock(11), rock(29), log());
    const stone = skin('rock', ROCK), wood = skin('driftwood', WOOD);
    if (world.region.snow) { frost(stone); frost(wood); }
    this.kinds = SHAPES.map((g, i) => new Many(g.clone(), i < 3 ? stone : wood, MOST[i], true, false, 'own'));
    for (const k of this.kinds) this.group.add(k.mesh);
  }
  update(p: THREE.Vector3, high: boolean) {
    this.group.visible = !high;
    if (high || (this.seen === this.world.version && p.distanceTo(this.last) < 14)) return;
    this.seen = this.world.version; this.last.copy(p);
    for (const k of this.kinds) k.n = 0;
    for (const { data: d } of this.world.tiles.values()) {
      const a = d.strewn, r = FAR;
      if (d.lod || !a.length || p.x < d.x - r || p.z < d.z - r || p.x > d.x + d.size + r || p.z > d.z + d.size + r) continue;
      for (let i = 0; i < a.length; i += 7) {
        const kind = a[i + 5], m = this.kinds[kind], own = a[i + 6], one = own % 1, tilt = kind < 3 ? 0.7 : 0;
        // Small ones are not missed far away.
        if (m.full || Math.hypot(a[i] - p.x, a[i + 2] - p.z) > REACH[kind] * Math.min(1, a[i + 4] * 1.8)) continue;
        // How high above the water it lies is in the whole part of its number.
        m.own!.setXYZ(m.n, own % 1, a[i + 1] - Math.floor(own) / 20, 0);
        m.add(a[i], a[i + 1], a[i + 2], a[i + 3], (one - 0.5) * tilt, a[i + 4], (((one * 17) % 1) - 0.5) * tilt);
      }
    }
    for (const k of this.kinds) k.done();
  }
  close() { this.group.removeFromParent(); for (const k of this.kinds) { k.mesh.geometry.dispose(); k.mesh.dispose(); } }
}
