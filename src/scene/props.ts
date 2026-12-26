import { ALPINE_REACH } from './cover';
import { frost } from './snow';
import * as THREE from 'three';
import { grove, FORM, SPECIES, speciesOf as numberOf, type Species } from '../shared/species';
import { PALMS, PLOT, THING, TREE, type TileData } from '../shared/types';
import type { World } from '../world';
import { bark, makeRoom, world as shared } from './materials';
import { Fleet, kindOf, paintOf, standing } from './cars';
import { back, moving } from './film/marks';
import { Flora } from './flora';
import { type Eye, Many } from './many';
import { BARK, want } from './textures';
import { GROWN, sprout } from './sprout';
import { lamp, lantern, signal, signalLights } from './models';
import { plotShapes, type Plant } from './garden';
import { bulb, hued, street, warmAt } from './lamps';
import { LIT, lit } from './light';
import { FARTHER } from './shade';
import { farShapes, feet, shrub, thingShapes } from './things';
import { pole, Wires } from './wires';
import { BOUGH, CLUMP, clumps, leafless, leafPicture, speciesOf, SPRAY } from './trees';

const mixed = (l: number[][]) => l.map((k) => k.map((c) => new THREE.Color(c)));
const FIRS = [0x435d36, 0x4b663b, 0x3d5635, 0x546e3f, 0x465f3f];
/** For each kind of TREE. */
const GREENS = mixed([[0x5f7d41, 0x6c8947, 0x55753c, 0x7a9450, 0x648148, 0x869b57], FIRS, [0x64803c, 0x708a44, 0x5c7a39], FIRS, [0x6b8247, 0x75894c, 0x5f7842], [0x76903f, 0x6b883d, 0x84984a], [0x57753a, 0x617e3f, 0x4f6d38], [0x36502f, 0x3d5834, 0x304a2e]]);
/** For each kind of PLOT. White fences stay white, and the colour of walls depends on the country. */
const PLOTS = mixed([[0x4c6b37, 0x5c7b3e, 0x42613a, 0x6c8746, 0x3f5c34], [0x4a6a38, 0x55743c], [0x5c7f38, 0x6a8a40, 0x527435], [0x7f9a86, 0x8aa392, 0x74907a], [0x456634, 0x4f7038, 0x587a3e], [0x8f7a62, 0x9c8468, 0x7d6c5a, 0x86817a], [0xefede6], [0xffffff]]);
const FLOWERS = mixed([[0xb8668a, 0xcf93ab, 0x7f88bd, 0x9c90c4, 0xe6e2d8, 0xa8434c, 0xe0ddd2]])[0];
/** Closer than this trees show every twig. */
const CLOSE = 72, FROM_AFAR = 420;
/** Leaves that have begun to turn. */
const TURNED = [0xb39a48, 0xa8923f, 0xbfa24a, 0x9f7a3a, 0x8f8a42, 0xa0603a].map((c) => new THREE.Color(c));
/** Colours for each kind of thing, in the order of THING. */
const COATS = [[0xb3261c, 0xb3261c, 0xd8a81c, 0x9fa4a3], [0xffffff], [0xffffff], [0x8d8a84, 0x9a5a3c, 0x55595b, 0x3f4a42], [0xffffff], [0x4c6350, 0x7d8380, 0x2f4d6b], [0xffffff], [0xa3392c, 0x2f5a45, 0xd9cdb0, 0x27415f, 0xc98a2c], [0xd8d2c4, 0x6b4a30, 0x3a3f42, 0xb9a582], [0x23282c, 0x2c4a66, 0x7d2a26, 0x35584a, 0xb8b4a8, 0x1b1d1f]].map((l) => l.map((c) => new THREE.Color(c)));
const BIN = 128;
/** TileData.trees, forms (-1 if unmeasured), then the position used to choose the grove. */
const WOODY = 12, NAMED = SPECIES.map((s) => s.name), SHRUB = numberOf('shrub'), EVERGREEN = new Set((['shrub', 'holly', 'madrona'] as Species[]).map(numberOf));
/** From far away small trees are lost between the large ones. */
const lost = (a: Float32Array, i: number, d: number) => a[i + 6] >= 0 && d > FROM_AFAR && a[i + 7] < 3.5 + (d - FROM_AFAR) / 90;

/** Trees, parked cars, lamps and signals around the rider, picked anew every few metres. */
export class Props {
  readonly group = new THREE.Group();
  private crowns: Trees[] = []; private middle: Many; private plots: { plant: Plant; near: Many; far?: Many }[]; private blossoms: Many; private walls: THREE.Color[];
  readonly fleet: Fleet; private lamps: Many[]; private signals: Many; private lights: Many; private things: Many[]; private rows: Many[]; private shrubs: Many; private poles: Many[]; private wires = new Wires();
  private dark = false;
  /** Scanned plants. Until they are loaded the simple ones here stand in for them. */ readonly flora: Flora;
  /** Colour of the glass of the street lamps around the rider. */ private glass = { value: new THREE.Color(1, 0.82, 0.55) };
  /** Lamps near enough to light the street, and how far away they are now. */ private lit: { x: number; y: number; z: number; power: number; d: number }[] = [];
  private bins = new WeakMap<Float32Array, Map<number, Float32Array>>();
  private leaves: (picture: number) => THREE.MeshLambertMaterial;
  private seen = -1; private last = new THREE.Vector3(1e9, 0, 0); private lofty = false; private parking = 0;
  private aligned = false;
  private axis = { value: 0 };
  /** Trees are growing: when they were last drawn anew, and when they will be next. */ private young = false; private next = 0;

  constructor(private world: World, eye: Eye) {
    const wood = bark(), region = world.region;
    if (!region.snow) makeRoom(wood, true);
    this.flora = new Flora(region, () => { this.seen = -1; });
    this.group.add(this.flora.group);
    const leaves = (picture: number) => {
      const m = new THREE.MeshLambertMaterial({ map: PICTURES[picture] ??= leafPicture(picture), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide }), size = m.map!.userData.size as number;
      m.defines = { LEAF: '' }; // the sun shines through them: see scene/light.ts
      moving(m).onBeforeCompile = (s) => {
        Object.assign(s.uniforms, back, { uTime: shared.time, uWas: shared.was });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade; uniform float uTime, uWas;\nvec3 wind(vec3 o, float t) { float w = sin(t * 1.3 + o.x * .3 + position.y) * .5 + sin(t * 2.7 + o.z + position.x * 2.) * .5; return vec3(.035, 0., .02) * w * max(position.y, 2.) * .3; }')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vec3 moved_ = wind(instanceMatrix[3].xyz, uTime); transformed += moved_; moved_ = mat3(instanceMatrix) * (moved_ - wind(instanceMatrix[3].xyz, uWas));');
        // Leaves never turn their dark side to you. A card seen from its edge would be a streak, so it fades out. Dry leaves are brown.
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;')
          .replace('#include <map_fragment>', `#include <map_fragment>\nfloat lit_ = abs(vShade); diffuseColor.rgb *= (.42 + .92 * lit_) * mix(vec3(1.), vec3(2.3, 1.05, 2.1), step(vShade, -.001)); { vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(${picture === CLUMP ? '.1, .34' : '.01, .08'}, abs(dot(flat_, normalize(vViewPosition)))); vec2 px = fwidth(vMapUv) * ${size}.; diffuseColor.a *= 1. + .32 * max(0., log2(max(px.x, px.y))); }`)
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
      };
      m.customProgramCacheKey = () => `leaves${picture}`;
      if (region.snow) frost(m, picture === BOUGH ? 'fir' : 'branch');
      else makeRoom(m);
      return m;
    };
    // Around the Mediterranean and in Arabia grows the stout date palm, elsewhere the slim one of the tropics.
    const date = region.europe || (region.dry > 0.6 && region.cc !== 'us');
    for (const kind of Object.values(TREE)) {
      const k = speciesOf(kind, date), many = kind === TREE.leaf ? 110 : kind === TREE.tall ? 170 : 150;
      const set: Trees = { near: k.near.map((g) => new Many(g.leaves, leaves(k.close), many, true, true)), nearTrunk: k.near.map((g) => new Many(g.wood, wood, many, true)), far: new Many(k.far.leaves, leaves(k.away), 9000, true, true), farTrunk: new Many(region.snow && kind === TREE.leaf ? leafless() : k.far.wood, wood, kind === TREE.leaf ? 9900 : 9000, false) };
      set.far.mesh.layers.set(FARTHER);
      this.crowns.push(set);
      this.group.add(...set.near.map((m) => m.mesh), ...set.nearTrunk.map((m) => m.mesh), set.far.mesh, set.farTrunk.mesh);
    }
    this.leaves = leaves;
    this.middle = new Many(clumps(true), leaves(CLUMP), 900, true, true);
    const plots = plotShapes(), rough = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), bricks = ['gb', 'ie', 'nl', 'be', 'au'].includes(region.cc);
    this.walls = (bricks ? region.bricks : region.cc === 'jp' ? [0xa9a7a0, 0x9b9a94, 0xb5b1a6] : region.walls).map((c) => new THREE.Color(c));
    this.plots = plots.plants.map((plant) => {
      const look = () => (plant.leaves !== undefined ? leaves(plant.leaves) : plant.stone ? bark(bricks ? 4 : 8, bricks ? 1.25 : 2.2) : rough);
      return { plant, near: new Many(plant.near, look(), plant.far ? 160 : plant.most, true, true), far: plant.far ? new Many(plant.far, look(), plant.most, false, true) : undefined };
    });
    this.blossoms = new Many(plots.blossoms, rough, 160, false, true);
    this.group.add(this.middle.mesh, this.blossoms.mesh, ...this.plots.flatMap((p) => (p.far ? [p.near.mesh, p.far.mesh] : [p.near.mesh])));
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    this.fleet = new Fleet(this.group, eye, region.alpine ? 84 : 230, () => { world.parked = true; this.seen = -1; }, !!region.snow);
    if (region.snow) { frost(rough); frost(iron); frost(wood, 'bark'); want(BARK); }
    const shining = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    // Only the glass of a lamp has so much red.
    shining.onBeforeCompile = (s) => {
      s.uniforms.uNight = shared.night; s.uniforms.uGlass = this.glass;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform vec3 uGlass;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += step(.98, vColor.r) * vColor.rgb * (vColor.b > .5 ? uGlass : vec3(1., .82, .55)) * uNight * 5.;');
    };
    this.lamps = [new Many(lamp(), shining, 500, true), new Many(lantern(), shining, 260, true)];
    const { street, left } = world.region;
    this.signals = new Many(signal(street, left), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }), 160, true);
    const bulbs = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    bulbs.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: shared.time, uAxis: this.axis });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float which; varying float vOn; uniform float uTime, uAxis;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 f = normalize(instanceMatrix[2].xyz); float across = step(.5, pow(abs(f.x * cos(uAxis) + f.z * sin(uAxis)), 2.)); float t = mod(uTime + across * ${CYCLE / 2}., ${CYCLE}.);
          float now = t < ${GREEN}. ? 2. : t < ${GREEN + 2}. ? 1. : 0.; vOn = step(abs(now - which), .1); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.09, 1.6, vOn);');
    };
    this.lights = new Many(signalLights(street, left), bulbs, 160, false);
    this.things = (THINGS.length ? THINGS : THINGS = thingShapes()).map((g) => new Many(g, iron, 160, true, true));
    this.shrubs = new Many(shrub(), leaves(SPRAY), 160, true, true);
    this.rows = (AFAR.length ? AFAR : AFAR = farShapes()).map((g, i) => new Many(g, iron, 260, i !== THING.rack.id && i !== THING.bikes.id, true)); // the thin tubes of bikes throw no shadow one could see from there
    for (const m of [...this.things, ...this.rows, this.shrubs]) this.group.add(m.mesh);
    this.poles = [false, true].map((heavy) => new Many(pole(street, heavy), iron, 200, true));
    this.group.add(...this.lamps.map((m) => m.mesh), this.signals.mesh, this.lights.mesh, ...this.poles.map((m) => m.mesh), this.wires.mesh);
  }

  /** Whether traffic going this way has green. Must match the shader above. */
  go(yaw: number): boolean {
    const across = (Math.sin(yaw) * Math.cos(this.axis.value) - Math.cos(yaw) * Math.sin(this.axis.value)) ** 2 >= 0.5 ? 1 : 0;
    return (shared.time.value + (across * CYCLE) / 2) % CYCLE < GREEN;
  }
  night(on: boolean) { this.dark = on; this.seen = -1; }
  /** In the snow bare trees get real twigs, after the first picture. Until then simple limbs stand there. ready: makes shaders before anybody sees them, so that the ride does not stop for them. */
  async winter(ready: (o: THREE.Object3D) => Promise<void>) {
    if (!this.world.region.snow || this.flora.twigs) return;
    const { Twigs } = await import('./twigs'), set = this.crowns[TREE.leaf], group = new THREE.Group();
    const wood = set.nearTrunk.map((m) => new Many(new THREE.BufferGeometry(), m.mesh.material as THREE.Material, m.max, true, true));
    const twigs = new Twigs(wood, (n, picture) => { PICTURES[n] ??= picture(); return this.leaves(n); }, FROM_AFAR);
    group.add(...[...wood, ...twigs.all].map((m) => m.mesh));
    await ready(group);
    if (!this.group.parent) return;
    for (const m of set.nearTrunk) { m.mesh.removeFromParent(); m.mesh.geometry.dispose(); m.mesh.dispose(); }
    set.nearTrunk = wood; this.flora.twigs = twigs;
    this.group.add(group);
    this.seen = -1;
  }

  private bin(t: TileData, name: Kind, width: number): Map<number, Float32Array> {
    const a = t[name], have = this.bins.get(a);
    if (have) return have;
    const lists = new Map<number, number[]>(), step = name === 'trees' ? 6 : width, f = name === 'trees' ? t.forms : undefined;
    for (let i = 0; i < a.length; i += step) {
      // Leave a block before zero for things offset past the north or west edge.
      const k = (Math.floor((a[i] - t.x) / BIN) + 1) * 64 + Math.floor((a[i + 2] - t.z) / BIN) + 1, l = lists.get(k) ?? [];
      for (let j = 0; j < step; j++) l.push(a[i + j]);
      if (step < width) for (let j = 0, q = (i / 6) * 4; j < 4; j++) l.push(f ? f[q + j] : -1);
      if (name === 'trees') l.push(t.groves?.[i / 3] ?? a[i], t.groves?.[i / 3 + 1] ?? a[i + 2]);
      lists.set(k, l);
    }
    const out = new Map([...lists].map(([k, l]) => [k, new Float32Array(l)]));
    this.bins.set(a, out);
    return out;
  }
  /** All blocks of things within reach, the nearest first, whichever square of the map they belong to. */
  private blocks(name: Kind, width: number, x: number, z: number, reach: number): [number, Float32Array][] {
    const out: [number, Float32Array][] = [];
    for (const t of this.world.tiles.values()) {
      const d = t.data;
      if (d.lod || x < d.x - reach || z < d.z - reach || x > d.x + d.size + reach || z > d.z + d.size + reach) continue;
      const age = name === 'trees' && d.late ? (performance.now() - d.late) / 1000 : GROWN;
      for (const [k, a] of this.bin(d, name, width)) {
        const away = Math.hypot(d.x + (Math.floor(k / 64) - 0.5) * BIN - x, d.z + (k % 64 - 0.5) * BIN - z);
        if (away <= reach + BIN * 0.71) out.push([away, age < GROWN ? sprout(a, width, age, x, z) : a]);
      }
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  private each(name: Kind, width: number, x: number, z: number, reach: number, fn: (a: Float32Array, i: number, d: number) => void, blocks = this.blocks(name, width, x, z, reach)) {
    for (const [, a] of blocks) for (let i = 0; i < a.length; i += width) { const q = Math.hypot(a[i] - x, a[i + 2] - z); if (q < reach) fn(a, i, q); }
  }
  /** How many trees of each kind stand in a block. */
  private counts = new WeakMap<Float32Array, Uint32Array>();
  /** The share of each kind of tree that is drawn beyond FROM_AFAR. Where a kind has more trees than can be drawn, all of the farther ones stand thinner, and none are missing nearby. */
  private thinned(blocks: [number, Float32Array][]): number[] {
    const near = new Uint32Array(this.crowns.length), far = new Uint32Array(this.crowns.length);
    for (const [away, a] of blocks) {
      const to = away < FROM_AFAR ? near : far;
      if (to === far && a[6] >= 0) { for (let i = 0; i < a.length; i += WOODY) if (!lost(a, i, away)) far[a[i + 4]]++; continue; }
      let c = this.counts.get(a);
      if (!c) { c = new Uint32Array(this.crowns.length); for (let i = 4; i < a.length; i += WOODY) c[a[i]]++; this.counts.set(a, c); }
      for (let k = 0; k < c.length; k++) to[k] += c[k];
    }
    return this.crowns.map((c, k) => Math.min(1, Math.max(0, c.far.max - near[k]) / Math.max(1, far[k])));
  }

  /** The nearest lamps give light. One that is about to be replaced by a nearer one has faded by then, so nothing jumps. */
  private shine(p: THREE.Vector3) {
    if (!this.dark) return;
    const l = this.lit;
    for (const c of l) c.d = Math.hypot(c.x - p.x, c.z - p.z);
    l.sort((a, b) => a.d - b.d);
    const end = Math.min(l[5]?.d ?? 80, 80);
    for (let k = 0; k < 5; k++) { const c = l[k]; lit.set(LIT.gleam + k, c?.x ?? 0, c?.y ?? 0, c?.z ?? 0, c ? c.power * Math.min(1, Math.max(0, (end - c.d) / (end * 0.3))) : 0); }
    if (street.hue) { lit.set(LIT.hue, ...street.hue); const w = warmAt(p.x, p.z, 80); this.glass.value.setRGB(1, 0.93 - 0.11 * w, 0.8 - 0.25 * w); }
  }
  private foot(a: Float32Array, i: number) { return this.world.floor(a[i], a[i + 2], a[i + 1]).y; }
  update(p: THREE.Vector3, high: boolean, over = 0) {
    // While trees grow they are picked anew all the time, but never for more than a fifth of it. And once more when they are done.
    const now = performance.now(), was = this.young;
    this.young = false;
    for (const { data: d } of this.world.tiles.values()) if (d.late) { if (now - d.late < GROWN * 1000) this.young = true; else d.late = undefined; }
    if (this.young ? now > this.next : was) this.seen = -1;
    this.shine(p);
    const step = 40, radius = this.fleet.reach(over, step), changed = radius !== this.parking;
    if (!changed && this.seen === this.world.version && this.lofty === high && p.distanceTo(this.last) < (high ? step : 12)) return;
    if (changed || this.seen !== this.world.version || this.last.x !== p.x || this.last.z !== p.z) {
      this.parking = radius;
      this.fleet.parked.length = 0;
      const region = this.world.region;
      this.each('cars', 7, p.x, p.z, radius, (a, i) => {
        const travel = this.world.park(a, i);
        if (travel === null) return;
        const seed = a[i + 5], k = kindOf(region.cc, seed, true), car = standing(k, paintOf(k, seed), a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 6], seed);
        car.travel = travel;
        this.fleet.parked.push(car);
      });
    }
    this.lofty = high;
    this.seen = this.world.version;
    this.last.copy(p);
    const all = [this.middle, this.blossoms, ...(this.flora.twigs?.all ?? []), ...this.crowns.flatMap((c) => [...c.near, c.far, ...c.nearTrunk, c.farTrunk]), ...this.plots.flatMap((k) => (k.far ? [k.near, k.far] : [k.near]))];
    for (const m of all) m.n = 0;
    const { flora } = this;
    const tree = (a: Float32Array, i: number, d: number) => {
      const bare = region.snow && a[i + 4] === TREE.leaf && !EVERGREEN.has(a[i + 6]);
      if (!bare && flora.there && flora.covers(a[i + 4], a[i + 6] >= 0)) return;
      const kind = a[i + 4], c = this.crowns[kind], turn = a[i + 5], true_ = a[i + 6] >= 0, low = a[i + 6] === SHRUB, high_ = low ? a[i + 3] * 1.7 : a[i + 3], size = true_ && !PALMS[kind] ? Math.min(high_ * 1.9, Math.max(high_ * 0.5, a[i + 8] / FORM[kind][1])) : high_, tall = high_ / size, x = a[i], y = a[i + 1] - (low ? 2.7 * high_ : 0.1), z = a[i + 2], lone = (turn * 31) % 1 < 0.22, sort = lone ? (turn * 97) % 1 : grove(a[i + 10], a[i + 11], 1), v = Math.floor((kind ? (turn * 97) % 1 : sort) * c.near.length), near = !high && d < (region.alpine ? 47 : CLOSE) && !c.near[v].full;
      const leaf = near ? c.near[v] : !kind && d < 230 && !this.middle.full ? this.middle : c.far, stem = near ? c.nearTrunk[v] : c.farTrunk, palm = PALMS[kind];
      if (bare) {
        if (d >= FROM_AFAR) return;
        if (flora.twigs) flora.twigs.grow(this.world, turn, d, x, y, z, size, tall, high, a[i + 10], a[i + 11]); else if (!stem.full) stem.add(x, y, z, turn, 0, size, 0, tall);
        return;
      }
      if (leaf.full) return;
      const green = !kind && !EVERGREEN.has(a[i + 6]) && (lone ? (turn * 53) % 1 : grove(a[i + 10], a[i + 11], 2)) < region.fall ? TURNED : GREENS[kind], hue = kind ? turn * 100 : sort * 41 + (turn * 100) % 2;
      const id = palm ? leaf.add(x + Math.cos(turn) * palm.lean, y + palm.h * size, z + Math.sin(turn) * palm.lean, turn * 7, 0, 0.85 + size * 0.15) : leaf.add(x, y, z, turn, 0, size, 0, tall);
      leaf.tint(id, green[Math.floor(hue) % green.length], 0.84 + ((turn * 37) % 1) * 0.28);
      if (stem.full) return;
      if (near && flora.there) want(BARK);
      if (palm) stem.add(x, y, z, turn, 0, 1, 0, size); else if (d < FROM_AFAR && !low) stem.add(x, y, z, turn, 0, size, 0, tall);
    };
    // The closest get the full shape. So these wait until all are known.
    const region = this.world.region, first: [number, Float32Array, number][] = [];
    const reach = region.alpine ? ALPINE_REACH : high ? 2200 : 1100, blocks = this.blocks('trees', WOODY, p.x, p.z, reach), share = this.thinned(blocks);
    flora.sort(p, high, blocks, high ? [] : this.blocks('yard', 8, p.x, p.z, 190), reach, WOODY, NAMED);
    const close = blocks.filter(([d]) => d <= CLOSE + BIN * 0.71);
    if (!high) this.each('trees', WOODY, p.x, p.z, CLOSE, (a, i, d) => { if (!lost(a, i, d)) first.push([d, a, i]); }, close);
    for (const [d, a, i] of first.sort((a, b) => a[0] - b[0])) tree(a, i, d);
    this.each('trees', WOODY, p.x, p.z, reach, (a, i, d) => { if (!lost(a, i, d) && (high || d >= CLOSE) && (d < FROM_AFAR || (a[i + 5] * 61) % 1 < share[a[i + 4]])) tree(a, i, d); }, blocks);
    first.length = 0;
    if (!high) this.each('yard', 8, p.x, p.z, region.alpine ? 88 : 190, (a, i, d) => { if (region.snow && a[i + 6] < PLOT.hedge && a[i + 6] !== PLOT.bush) return; if (d < this.plots[a[i + 6]].plant.reach) first.push([d, a, i]); });
    for (const [d, a, i] of first.sort((a, b) => a[0] - b[0])) {
      const kind = a[i + 6], { plant, near, far } = this.plots[kind], seed = a[i + 7], m = far && (d > (plant.leaves === undefined ? 60 : 30) || near.full) ? far : near, row = kind >= PLOT.hedge;
      const green = kind < PLOT.agave && flora.there;
      if (m.full && !green) continue;
      const tones = kind === PLOT.wall ? this.walls : PLOTS[kind], id = green ? -1 : m.add(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], row ? 1 : a[i + 5], 0, row ? a[i + 5] : 0.8 + ((seed * 31) % 1) * 0.35);
      // Everything around one home has one seed, so a fence has one colour.
      if (!green) m.tint(id, tones[Math.floor(seed * 89) % tones.length], row ? 1 : 0.86 + ((seed * 17) % 1) * 0.28);
      if (!region.snow && kind === PLOT.bloom && !this.blossoms.full) this.blossoms.tint(this.blossoms.add(a[i], a[i + 1], a[i + 2], a[i + 3], 0, a[i + 5], 0, 0.8 + ((seed * 31) % 1) * 0.35), FLOWERS[Math.floor(seed * 71) % FLOWERS.length]);
    }
    for (const m of all) m.done();
    flora.winter(reach);
    this.lamps[0].n = this.lamps[1].n = this.signals.n = this.lights.n = 0;
    this.lit = [];
    if (!high) {
      this.each('lamps', 5, p.x, p.z, region.alpine ? 170 : 420, (a, i, d) => {
        const kind = a[i + 4], wall = kind === 1, m = this.lamps[wall ? 1 : 0], b = bulb(kind), y = wall || kind === -2 ? a[i + 1] : this.foot(a, i);
        if (!m.full && (!wall || d < 200)) m.add(a[i], y, a[i + 2], a[i + 3], 0, b.size, 0, b.tall);
        if (d < 90) this.lit.push({ x: a[i] + Math.sin(a[i + 3]) * b.out, y: y + b.up, z: a[i + 2] - Math.cos(a[i + 3]) * b.out, power: hued(kind, a[i], a[i + 2]) ? -b.gleam : b.gleam, d });
      });
      this.each('signals', 5, p.x, p.z, region.alpine ? 190 : 330, (a, i) => { if (!this.signals.full) { const y = this.foot(a, i); this.signals.add(a[i], y, a[i + 2], a[i + 3]); this.lights.add(a[i], y, a[i + 2], a[i + 3]); if (!this.aligned) { this.axis.value = Math.atan2(-Math.cos(a[i + 3]), Math.sin(a[i + 3])); this.aligned = true; } } });
    }
    for (const m of [...this.things, ...this.rows, this.shrubs, ...this.poles]) m.n = 0;
    this.wires.n = 0;
    if (!high) {
      // The pins must still meet the wires, even on the high side of a kerb.
      this.each('poles', 5, p.x, p.z, 260, (a, i) => {
        const m = this.poles[a[i + 4] < 0.34 ? 1 : 0], y = this.foot(a, i);
        if (!m.full) m.add(a[i], y - 0.05, a[i + 2], a[i + 3], 0, 1, 0, 1 + (a[i + 1] - y) / 9.75);
      });
      this.each('wires', 7, p.x, p.z, 260, (a, i) => this.wires.add(a, i));
    }
    this.wires.done();
    if (!high) this.each('things', 6, p.x, p.z, region.alpine ? 82 : 170, (a, i, d) => {
      const k = a[i + 4], far = this.rows[k], m = d > 26 || this.things[k].full ? far : this.things[k], seed = a[i + 5];
      if (m.full) return;
      const [y, pitch, roll] = feet(this.world, a, i);
      m.tint(m.add(a[i], y, a[i + 2], a[i + 3], pitch, 1, roll), COATS[k][Math.floor(seed * 89) % COATS[k].length]);
      if (k === THING.planter.id) this.shrubs.tint(this.shrubs.add(a[i], y, a[i + 2], seed * 6.28, 0, 0.85 + seed * 0.4), GREENS[0][Math.floor(seed * 53) % GREENS[0].length], 1.05);
    });
    for (const m of [...this.things, ...this.rows, this.shrubs, ...this.poles]) m.done();
    for (const m of [...this.lamps, this.signals, this.lights]) m.done();
    this.shine(p);
    if (this.young) { const end = performance.now(); this.next = end + Math.max(30, (end - now) * 4); }
  }
  /** Benches and tables, for whoever wants to sit down. */
  seatsNear(x: number, z: number, reach: number, fn: (kind: number, x: number, y: number, z: number, yaw: number, seed: number) => void) { this.each('things', 6, x, z, reach, (a, i) => { const k = a[i + 4]; if (k === THING.bench.id || k === THING.cafe.id || k === THING.table.id) fn(k, a[i], feet(this.world, a, i)[0], a[i + 2], a[i + 3], a[i + 5]); }); }
  /** Where a bird can sit, and the trees that a squirrel can run up. */
  perches(x: number, z: number, reach: number, lamp: (x: number, y: number, z: number) => void, tree: (x: number, z: number) => void) { this.each('lamps', 5, x, z, reach, (a, i) => { if (a[i + 4] <= 0) lamp(a[i] + Math.sin(a[i + 3]) * 2.1, (a[i + 4] === -2 ? a[i + 1] : this.foot(a, i)) + 7.63, a[i + 2] - Math.cos(a[i + 3]) * 2.1); }); this.each('trees', WOODY, x, z, Math.min(reach, 80), (a, i) => { if (a[i + 4] === TREE.leaf || a[i + 4] === TREE.tall) tree(a[i], a[i + 2]); }); }
  /** back: how many metres before it the cars wait. */
  signalsNear(x: number, z: number, reach: number, fn: (x: number, z: number, yaw: number, back: number) => void) { this.each('signals', 5, x, z, reach, (a, i) => fn(a[i], a[i + 2], a[i + 3], a[i + 4])); }
  close() { this.flora.close(); this.fleet.close(); this.wires.close(); this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } }); }
}
interface Trees { near: Many[]; far: Many; nearTrunk: Many[]; farTrunk: Many }
const PICTURES: THREE.Texture[] = [];
let THINGS: THREE.BufferGeometry[] = [], AFAR: THREE.BufferGeometry[] = [];
type Kind = 'trees' | 'yard' | 'cars' | 'lamps' | 'signals' | 'things' | 'poles' | 'wires';
const CYCLE = 30, GREEN = 12;

