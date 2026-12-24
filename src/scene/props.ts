import * as THREE from 'three';
import { THING } from '../shared/types';
import type { World } from '../world';
import { world as shared } from './materials';
import { Fleet, kindOf, paintOf } from './cars';
import { Many } from './many';
import { bark } from './materials';
import { lamp, lantern, signal, signalLights } from './models';
import { shrub, thingShapes } from './things';
import { pole, Wires } from './wires';
import { crown, grow, GROWN, leafPicture, sprayPicture, trunk } from './trees';

const GREENS = [[0x5f7d41, 0x6c8947, 0x55753c, 0x7a9450, 0x648148, 0x869b57], [0x2f4a33, 0x365439, 0x3c5a3a, 0x2b4232], [0x64803c, 0x708a44]].map((l) => l.map((c) => new THREE.Color(c)));
/** Leaves that have begun to turn. */
const TURNED = [0xb39a48, 0xa8923f, 0xbfa24a, 0x9f7a3a, 0x8f8a42, 0xa0603a].map((c) => new THREE.Color(c));
/** Trees along one street were planted together: they are of one kind, and turn together. */
const grove = (x: number, z: number, k: number) => { const s = Math.sin(Math.floor(x / 95) * 127.1 + Math.floor(z / 95) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Colours for each kind of thing, in the order of THING. */
const COATS = [[0xb3261c, 0xb3261c, 0xd8a81c, 0x9fa4a3], [0xffffff], [0xffffff], [0x8d8a84, 0x9a5a3c, 0x55595b, 0x3f4a42], [0xffffff], [0x4c6350, 0x7d8380, 0x2f4d6b], [0xffffff], [0xa3392c, 0x2f5a45, 0xd9cdb0, 0x27415f, 0xc98a2c], [0xd8d2c4, 0x6b4a30, 0x3a3f42, 0xb9a582], [0x23282c, 0x2c4a66, 0x7d2a26, 0x35584a, 0xb8b4a8, 0x1b1d1f]].map((l) => l.map((c) => new THREE.Color(c)));
const BIN = 128;

/** Trees, parked cars, lamps and signals around the rider, picked anew every few metres. */
export class Props {
  readonly group = new THREE.Group();
  private crowns: Trees[] = []; private middle: Many;
  private cars: Fleet; private lamps: Many[]; private signals: Many; private lights: Many; private things: Many[]; private shrubs: Many; private poles: Many[]; private wires = new Wires();
  private glow: THREE.PointLight[] = [];
  /** Lamps near enough to light the street, and how far away they are now. */ private lit: { x: number; y: number; z: number; power: number; d: number }[] = [];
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
          .replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb *= .62 + .72 * vShade; { vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(${kind || picture === SPRAY ? '.01, .08' : '.1, .34'}, abs(dot(flat_, normalize(vViewPosition)))); vec2 px = fwidth(vMapUv) * ${picture === SPRAY ? '1024.' : '512.'}; diffuseColor.a *= 1. + .32 * max(0., log2(max(px.x, px.y))); }`)
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., 1.05, .5) * uSunColour * (.17 + pow(max(dot(normalize((vec4(-vViewPosition, 0.) * viewMatrix).xyz), uSunAt), 0.), 3.) * .9) * vShade;');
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
    this.middle = new Many(crown(0, true), leaves(0, 0), 900, true, true);
    this.group.add(this.middle.mesh);
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    this.cars = new Fleet(this.group, 420, 36, () => { this.seen = -1; });
    const shining = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    // Only the glass of a lamp has so much red.
    shining.onBeforeCompile = (s) => {
      s.uniforms.uNight = shared.night;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += step(.98, vColor.r) * vColor.rgb * vec3(1., .82, .55) * uNight * 5.;');
    };
    this.lamps = [new Many(lamp(), shining, 500, true), new Many(lantern(), shining, 260, true)];
    const { street, left } = world.region;
    this.signals = new Many(signal(street, left), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }), 160, true);
    const bulbs = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    bulbs.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.time, uAxis: this.axis });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float which; varying float vOn; uniform float uTime, uAxis;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 f = normalize(instanceMatrix[2].xyz); float across = step(.5, pow(f.x * cos(uAxis) + f.z * sin(uAxis), 2.)); float t = mod(uTime + across * ${CYCLE / 2}., ${CYCLE}.);
          float now = t < ${GREEN}. ? 2. : t < ${GREEN + 2}. ? 1. : 0.; vOn = step(abs(now - which), .1); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.09, 1.6, vOn);');
    };
    this.lights = new Many(signalLights(street, left), bulbs, 160, false);
    this.things = (THINGS.length ? THINGS : THINGS = thingShapes()).map((g) => new Many(g, iron, 160, true, true));
    this.shrubs = new Many(shrub(), leaves(0, SPRAY), 160, true, true);
    for (const m of [...this.things, this.shrubs]) this.group.add(m.mesh);
    this.poles = [false, true].map((heavy) => new Many(pole(street, heavy), iron, 200, true));
    this.group.add(...this.lamps.map((m) => m.mesh), this.signals.mesh, this.lights.mesh, ...this.poles.map((m) => m.mesh), this.wires.mesh);
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffc98a, 0, 34, 1.4); l.visible = false; this.glow.push(l); this.group.add(l); }
  }

  /** Whether traffic going this way has green. Must match the shader above. */
  go(yaw: number): boolean {
    const across = (Math.sin(yaw) * Math.cos(this.axis.value) - Math.cos(yaw) * Math.sin(this.axis.value)) ** 2 >= 0.5 ? 1 : 0;
    return (shared.time.value + (across * CYCLE) / 2) % CYCLE < GREEN;
  }
  night(on: boolean) { for (const l of this.glow) l.visible = on; this.seen = -1; }

  private bin(key: string, name: Kind, width: number): Map<number, Float32Array> {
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
  private each(name: Kind, width: number, x: number, z: number, reach: number, fn: (a: Float32Array, i: number, d: number) => void) {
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

  /** The nearest lamps give light. One that is about to be replaced by a nearer one has faded by then, so nothing jumps. */
  private shine(p: THREE.Vector3) {
    if (!this.glow[0].visible) return;
    const l = this.lit;
    for (const c of l) c.d = Math.hypot(c.x - p.x, c.z - p.z);
    l.sort((a, b) => a.d - b.d);
    const end = Math.min(l[this.glow.length]?.d ?? 80, 80);
    this.glow.forEach((g, k) => { const c = l[k]; g.intensity = c ? c.power * Math.min(1, Math.max(0, (end - c.d) / (end * 0.3))) : 0; if (c) g.position.set(c.x, c.y, c.z); });
  }
  update(p: THREE.Vector3, high: boolean) {
    this.shine(p);
    if (this.seen === this.world.version && this.lofty === high && p.distanceTo(this.last) < 12) return;
    this.lofty = high;
    if (this.seen !== this.world.version) for (const k of this.bins.keys()) if (!this.world.tiles.has(k.slice(k.indexOf('/') + 1))) this.bins.delete(k);
    this.seen = this.world.version;
    this.last.copy(p);
    for (const c of this.crowns) for (const m of [...c.near, c.far, ...c.nearTrunk, c.farTrunk]) m.n = 0;
    this.middle.n = 0;
    this.each('trees', 6, p.x, p.z, high ? 2200 : 1100, (a, i, d) => {
      const kind = a[i + 4], c = this.crowns[kind], lone = (a[i + 5] * 31) % 1 < 0.22, sort = lone ? (a[i + 5] * 97) % 1 : grove(a[i], a[i + 2], 1), v = Math.floor(sort * c.near.length), near = d < 72 && !high && !c.near[v].full, leaf = near ? c.near[v] : !kind && d < 230 && !this.middle.full ? this.middle : c.far, stem = near ? c.nearTrunk[v] : c.farTrunk;
      if (leaf.full) return;
      const turn = a[i + 5], green = !kind && (lone ? (turn * 53) % 1 : grove(a[i], a[i + 2], 2)) < this.world.region.fall ? TURNED : GREENS[kind], hue = kind ? turn * 100 : sort * 41 + (turn * 100) % 2, id = leaf.add(a[i], a[i + 1] - 0.1, a[i + 2], turn, 0, a[i + 3]);
      leaf.tint(id, green[Math.floor(hue) % green.length], 0.84 + ((turn * 37) % 1) * 0.28);
      if (d < 420) stem.add(a[i], a[i + 1] - 0.1, a[i + 2], turn, 0, a[i + 3]);
    });
    for (const c of this.crowns) for (const m of [...c.near, c.far, ...c.nearTrunk, c.farTrunk]) m.done();
    this.middle.done();
    this.cars.clear();
    if (!high) this.each('cars', 7, p.x, p.z, 230, (a, i, d) => { const k = kindOf(this.world.region.cc, a[i + 5], true); this.cars.add(k, d, paintOf(k, a[i + 5]), a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 6]); });
    this.cars.done();
    this.lamps[0].n = this.lamps[1].n = this.signals.n = this.lights.n = 0;
    this.lit = [];
    if (!high) {
      this.each('lamps', 5, p.x, p.z, 420, (a, i, d) => {
        const wall = a[i + 4] > 0, m = this.lamps[wall ? 1 : 0], out = wall ? 0.95 : 2.1;
        if (!m.full && (!wall || d < 200)) m.add(a[i], a[i + 1], a[i + 2], a[i + 3]);
        if (d < 90) this.lit.push({ x: a[i] + Math.sin(a[i + 3]) * out, y: a[i + 1] + (wall ? -0.45 : 7.2), z: a[i + 2] - Math.cos(a[i + 3]) * out, power: wall ? 13 : 26, d });
      });
      this.each('signals', 5, p.x, p.z, 330, (a, i) => { if (!this.signals.full) { this.signals.add(a[i], a[i + 1], a[i + 2], a[i + 3]); this.lights.add(a[i], a[i + 1], a[i + 2], a[i + 3]); if (this.signals.n === 1) this.axis.value = Math.atan2(-Math.cos(a[i + 3]), Math.sin(a[i + 3])); } });
    }
    for (const m of [...this.things, this.shrubs, ...this.poles]) m.n = 0;
    this.wires.n = 0;
    if (!high) {
      this.each('poles', 5, p.x, p.z, 260, (a, i) => { const m = this.poles[a[i + 4] < 0.34 ? 1 : 0]; if (!m.full) m.add(a[i], a[i + 1] - 0.05, a[i + 2], a[i + 3]); });
      this.each('wires', 7, p.x, p.z, 260, (a, i) => this.wires.add(a, i));
    }
    this.wires.done();
    if (!high) this.each('things', 6, p.x, p.z, 170, (a, i, d) => {
      const k = a[i + 4], m = this.things[k], seed = a[i + 5];
      if (m.full || (k === THING.bikes.id && d > 80)) return;
      m.tint(m.add(a[i], a[i + 1], a[i + 2], a[i + 3]), COATS[k][Math.floor(seed * 89) % COATS[k].length]);
      if (k === THING.planter.id) this.shrubs.tint(this.shrubs.add(a[i], a[i + 1], a[i + 2], seed * 6.28, 0, 0.85 + seed * 0.4), GREENS[0][Math.floor(seed * 53) % GREENS[0].length], 1.05);
    });
    for (const m of [...this.things, this.shrubs, ...this.poles]) m.done();
    for (const m of [...this.lamps, this.signals, this.lights]) m.done();
    this.shine(p);
  }
  /** back: how many metres before it the cars wait. */
  signalsNear(x: number, z: number, reach: number, fn: (x: number, z: number, yaw: number, back: number) => void) { this.each('signals', 5, x, z, reach, (a, i) => fn(a[i], a[i + 2], a[i + 3], a[i + 4])); }
  close() { this.cars.close(); this.wires.close(); this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } }); }
}
interface Trees { near: Many[]; far: Many; nearTrunk: Many[]; farTrunk: Many }
const PICTURES: THREE.Texture[] = [], SPRAY = 3;
let THINGS: THREE.BufferGeometry[] = [];
type Kind = 'trees' | 'cars' | 'lamps' | 'signals' | 'things' | 'poles' | 'wires';
const CYCLE = 30, GREEN = 12;

