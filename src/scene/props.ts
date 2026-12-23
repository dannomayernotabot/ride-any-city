import * as THREE from 'three';
import type { World } from '../world';
import { world as shared } from './materials';
import { fineCar } from './cars';
import { bark, carPaint } from './materials';
import { car, CAR_COLOURS, lamp, signal, signalLights } from './models';
import { crown, grow, GROWN, leafPicture, sprayPicture, trunk } from './trees';

/** Writes a turn about y, a pitch, a size and a place straight into an instance matrix. */
export function place(a: Float32Array, i: number, x: number, y: number, z: number, yaw: number, pitch = 0, size = 1) {
  const c = Math.cos(-yaw), s = Math.sin(-yaw), p = Math.cos(pitch), q = Math.sin(pitch), o = i * 16;
  a[o] = c * size; a[o + 1] = 0; a[o + 2] = -s * size; a[o + 3] = 0;
  a[o + 4] = s * q * size; a[o + 5] = p * size; a[o + 6] = c * q * size; a[o + 7] = 0;
  a[o + 8] = s * p * size; a[o + 9] = -q * size; a[o + 10] = c * p * size; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}

export class Many {
  readonly mesh: THREE.InstancedMesh;
  n = 0;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, readonly max: number, shadow: boolean, coloured = false) {
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = shadow;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (coloured) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  }
  get full() { return this.n >= this.max; }
  add(x: number, y: number, z: number, yaw: number, pitch = 0, size = 1): number { place(this.mesh.instanceMatrix.array as Float32Array, this.n, x, y, z, yaw, pitch, size); return this.n++; }
  tint(i: number, c: THREE.Color, k = 1) { const a = this.mesh.instanceColor!.array as Float32Array; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  done() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = this.n > 0;
  }
}

const GREENS = [[0x5f7d3a, 0x6f8c42, 0x4f7034, 0x7d9448, 0x587a3e, 0x8a9a45], [0x2f4a33, 0x365439, 0x3c5a3a, 0x2b4232], [0x64803c, 0x708a44]].map((l) => l.map((c) => new THREE.Color(c)));
const PAINTS = CAR_COLOURS.map((c) => new THREE.Color(c));
const BIN = 128;

export const carMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, envMapIntensity: 1.1 });
export const carShapes = () => [0, 1, 2].map(car);

/** Trees, parked cars, lamps and signals around the rider, picked anew every few metres. */
export class Props {
  readonly group = new THREE.Group();
  private crowns: Trees[] = [];
  private cars: Many[]; private closeCars: Many[]; private lamps: Many; private signals: Many; private lights: Many;
  private glow: THREE.PointLight[] = [];
  private bins = new Map<string, Map<number, Float32Array>>();
  private seen = -1; private last = new THREE.Vector3(1e9, 0, 0); private lofty = false;
  private axis = { value: 0 };

  constructor(private world: World) {
    const wood = bark();
    const leaves = (kind: number, picture: number) => {
      const m = new THREE.MeshLambertMaterial({ map: PICTURES[picture] ??= picture === SPRAY ? sprayPicture() : leafPicture(kind), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uTime: shared.time, uSunAt: shared.sun, uSunColour: shared.sunColour });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade; uniform float uTime;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; { vec3 o = instanceMatrix[3].xyz; float w = sin(uTime * 1.3 + o.x * .3 + position.y) * .5 + sin(uTime * 2.7 + o.z + position.x * 2.) * .5; transformed.x += w * .035 * position.y * .3; transformed.z += w * .02 * position.y * .3; }');
        // Leaves light up when the sun is behind them, and never turn their dark side to you. A card seen from its edge would be a streak, so it fades out.
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade; uniform vec3 uSunAt, uSunColour;')
          .replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb *= .45 + .75 * vShade; { vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(${kind || picture === SPRAY ? '.01, .08' : '.1, .34'}, abs(dot(flat_, normalize(vViewPosition)))); vec2 px = fwidth(vMapUv) * ${picture === SPRAY ? '1024.' : '512.'}; diffuseColor.a *= 1. + .32 * max(0., log2(max(px.x, px.y))); }`)
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., 1.05, .5) * uSunColour * (.12 + pow(max(dot(normalize((vec4(-vViewPosition, 0.) * viewMatrix).xyz), uSunAt), 0.), 3.) * .9) * vShade;');
      };
      m.customProgramCacheKey = () => `leaves${kind}${picture}`;
      return m;
    };
    for (const kind of [0, 1, 2]) {
      const set: Trees = { near: [], nearTrunk: [], far: new Many(crown(kind, false), leaves(kind, kind), 9000, false, true), farTrunk: new Many(trunk(kind, false), wood, 9000, false) };
      if (kind) { set.near.push(new Many(crown(kind, true), leaves(kind, kind), 300, true, true)); set.nearTrunk.push(new Many(trunk(kind, true), wood, 300, true)); }
      else for (let i = 0; i < GROWN; i++) { const g = grow(i); set.near.push(new Many(g.leaves, leaves(kind, SPRAY), 110, true, true)); set.nearTrunk.push(new Many(g.wood, wood, 110, true)); }
      this.crowns.push(set);
      this.group.add(set.far.mesh, set.farTrunk.mesh, ...set.near.map((m) => m.mesh), ...set.nearTrunk.map((m) => m.mesh));
    }
    const paint = carMaterial(), iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    this.cars = carShapes().map((g) => new Many(g, paint, 260, true, true));
    this.closeCars = [0, 1, 2].map((k) => new Many(FINE[k] ??= fineCar(k), carPaint(), 40, true, true));
    this.lamps = new Many(lamp(), iron, 500, true);
    this.signals = new Many(signal(), iron, 160, true);
    const bulbs = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    bulbs.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.time, uAxis: this.axis });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float which; varying float vOn; uniform float uTime, uAxis;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 f = normalize(instanceMatrix[2].xyz); float across = step(.5, pow(f.x * cos(uAxis) + f.z * sin(uAxis), 2.)); float t = mod(uTime + across * ${CYCLE / 2}., ${CYCLE}.);
          float now = t < ${GREEN}. ? 2. : t < ${GREEN + 2}. ? 1. : 0.; vOn = step(abs(now - which), .1); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.09, 1.6, vOn);');
    };
    this.lights = new Many(signalLights(), bulbs, 160, false);
    for (const c of [...this.cars, ...this.closeCars]) this.group.add(c.mesh);
    this.group.add(this.lamps.mesh, this.signals.mesh, this.lights.mesh);
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffc98a, 0, 34, 1.4); l.visible = false; this.glow.push(l); this.group.add(l); }
  }

  /** Whether traffic going this way has green. Must match the shader above. */
  go(yaw: number): boolean {
    const across = (Math.sin(yaw) * Math.cos(this.axis.value) - Math.cos(yaw) * Math.sin(this.axis.value)) ** 2 >= 0.5 ? 1 : 0;
    return (shared.time.value + (across * CYCLE) / 2) % CYCLE < GREEN;
  }
  night(on: boolean) { for (const l of this.glow) l.visible = on; this.seen = -1; }

  private bin(key: string, name: 'trees' | 'cars' | 'lamps' | 'signals', width: number): Map<number, Float32Array> {
    const id = `${name}/${key}`, have = this.bins.get(id);
    if (have) return have;
    const t = this.world.tiles.get(key)!.data, a = t[name], lists = new Map<number, number[]>();
    for (let i = 0; i < a.length; i += width) {
      const k = Math.floor((a[i] - t.x) / BIN) * 64 + Math.floor((a[i + 2] - t.z) / BIN), l = lists.get(k) ?? [];
      for (let j = 0; j < width; j++) l.push(a[i + j]);
      lists.set(k, l);
    }
    const out = new Map([...lists].map(([k, l]) => [k, new Float32Array(l)]));
    this.bins.set(id, out);
    return out;
  }
  private each(name: 'trees' | 'cars' | 'lamps' | 'signals', width: number, x: number, z: number, reach: number, fn: (a: Float32Array, i: number, d: number) => void) {
    for (const [key, t] of this.world.tiles) {
      const d = t.data;
      if (d.lod || x < d.x - reach || z < d.z - reach || x > d.x + d.size + reach || z > d.z + d.size + reach) continue;
      for (const [k, a] of this.bin(key, name, width)) {
        const bx = d.x + Math.floor(k / 64) * BIN + BIN / 2, bz = d.z + (k % 64) * BIN + BIN / 2;
        if (Math.hypot(bx - x, bz - z) > reach + BIN * 0.71) continue;
        for (let i = 0; i < a.length; i += width) { const q = Math.hypot(a[i] - x, a[i + 2] - z); if (q < reach) fn(a, i, q); }
      }
    }
  }

  update(p: THREE.Vector3, high: boolean) {
    if (this.seen === this.world.version && this.lofty === high && p.distanceTo(this.last) < 12) return;
    this.lofty = high;
    if (this.seen !== this.world.version) for (const k of this.bins.keys()) if (!this.world.tiles.has(k.slice(k.indexOf('/') + 1))) this.bins.delete(k);
    this.seen = this.world.version;
    this.last.copy(p);
    for (const c of this.crowns) for (const m of [...c.near, c.far, ...c.nearTrunk, c.farTrunk]) m.n = 0;
    this.each('trees', 6, p.x, p.z, high ? 2200 : 1100, (a, i, d) => {
      const kind = a[i + 4], c = this.crowns[kind], v = Math.floor(a[i + 5] * 97) % c.near.length, near = d < 80 && !high && !c.near[v].full, leaf = near ? c.near[v] : c.far, stem = near ? c.nearTrunk[v] : c.farTrunk;
      if (leaf.full) return;
      const green = GREENS[kind], turn = a[i + 5], id = leaf.add(a[i], a[i + 1] - 0.1, a[i + 2], turn, 0, a[i + 3]);
      leaf.tint(id, green[Math.floor(turn * 100) % green.length], 0.86 + ((turn * 37) % 1) * 0.3);
      if (d < 420) stem.add(a[i], a[i + 1] - 0.1, a[i + 2], turn, 0, a[i + 3]);
    });
    for (const c of this.crowns) for (const m of [...c.near, c.far, ...c.nearTrunk, c.farTrunk]) m.done();
    for (const c of [...this.cars, ...this.closeCars]) c.n = 0;
    if (!high) this.each('cars', 6, p.x, p.z, 230, (a, i, d) => {
      const s = a[i + 5], k = s < 0.45 ? 0 : s < 0.78 ? 1 : 2, m = d < 42 && !this.closeCars[k].full ? this.closeCars[k] : this.cars[k];
      if (!m.full) m.tint(m.add(a[i], a[i + 1] + 0.05, a[i + 2], a[i + 3], a[i + 4]), PAINTS[Math.floor(s * 997) % PAINTS.length]);
    });
    for (const c of [...this.cars, ...this.closeCars]) c.done();
    this.lamps.n = this.signals.n = this.lights.n = 0;
    const close: [number, Float32Array, number][] = [];
    if (!high) {
      this.each('lamps', 4, p.x, p.z, 420, (a, i, d) => { if (!this.lamps.full) this.lamps.add(a[i], a[i + 1], a[i + 2], a[i + 3]); if (d < 70) close.push([d, a, i]); });
      this.each('signals', 5, p.x, p.z, 330, (a, i) => { if (!this.signals.full) { this.signals.add(a[i], a[i + 1], a[i + 2], a[i + 3]); this.lights.add(a[i], a[i + 1], a[i + 2], a[i + 3]); if (this.signals.n === 1) this.axis.value = Math.atan2(-Math.cos(a[i + 3]), Math.sin(a[i + 3])); } });
    }
    this.lamps.done(); this.signals.done(); this.lights.done();
    close.sort((a, b) => a[0] - b[0]);
    this.glow.forEach((l, k) => { const c = close[k]; l.intensity = c ? 26 : 0; if (c) l.position.set(c[1][c[2]] + Math.sin(c[1][c[2] + 3]) * 2.1, c[1][c[2] + 1] + 7.2, c[1][c[2] + 2] - Math.cos(c[1][c[2] + 3]) * 2.1); });
  }
  signalsNear(x: number, z: number, reach: number, fn: (x: number, z: number, yaw: number) => void) { this.each('signals', 5, x, z, reach, (a, i) => fn(a[i], a[i + 2], a[i + 3])); }
  close() { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } }); }
}
interface Trees { near: Many[]; far: Many; nearTrunk: Many[]; farTrunk: Many }
const PICTURES: THREE.Texture[] = [], SPRAY = 3;
/** Cars are costly to shape, so each is made once and kept. */
export const FINE: THREE.BufferGeometry[] = [];
const CYCLE = 30, GREEN = 12;

