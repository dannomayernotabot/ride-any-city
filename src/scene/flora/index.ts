import * as THREE from 'three';
import { plan } from '../../machine';
import type { Region } from '../../shared/region';
import { FORM } from '../../shared/species';
import { PLOT, TREE } from '../../shared/types';
import { LIT, lit } from '../light';
import { place } from '../many';
import { world as shared } from '../materials';
import { once, small } from '../pack';
import { Far } from './far';
import { EVEN, type Level, type LookName, LOOKS, NAMES } from './grow';
import { type Dress, dress } from './kinds';
import { barkSkin, leafSkin, pictures, shadeOf } from './skin';

// Plants made of scanned leaves, needles and bark. They come after the first ride has begun and take the place of the simple trees in trees.ts.
// Each has four versions: every leaf, half of them, a few large cards, and a picture of itself.

interface Stock { p: Awaited<ReturnType<typeof pictures>>; shapes: THREE.BufferGeometry[][]; far: Far; taken: number; /** For each of LOOKS: leaves, bark. */ skins: THREE.Material[][]; shade: THREE.Material; warm?: Promise<unknown>; ready: boolean }
const breath = () => new Promise<void>((ok) => setTimeout(ok, 8));
/** All that is the same in every city. Grown a little at a time, so that no picture has to wait for it. */
const stock = once<Stock>(async () => {
  const p = await pictures(), shapes: THREE.BufferGeometry[][] = [];
  for (const n of NAMES) { const l: THREE.BufferGeometry[] = []; for (const level of [0, 1, 2] as Level[]) { l.push(LOOKS[n].grow(level).done()); await breath(); } shapes.push(l); }
  const leaves = leafSkin(p);
  return { p, shapes, far: new Far(p), taken: -1, skins: NAMES.map((n) => [leaves, barkSkin(p, LOOKS[n])]), shade: shadeOf(p), ready: false };
}, plan.trees);

/** The same shape for many plants. Only what is new goes to the graphics card. */
class Herd {
  readonly mesh: THREE.InstancedMesh; n = 0; readonly own: THREE.InstancedBufferAttribute;
  /** For shadows only: how many of them reach the first shadow map, the first two, all. */ readonly upTo = [0, 0, 0];
  constructor(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], readonly max: number, shade?: THREE.Material) {
    const own = new THREE.BufferGeometry();
    for (const k in g.attributes) own.setAttribute(k, g.attributes[k]);
    for (const q of g.groups) own.addGroup(q.start, q.count, q.materialIndex);
    own.setIndex(g.index); own.setAttribute('own', this.own = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
    this.mesh = new THREE.InstancedMesh(own, m, max); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const a of [this.own, this.mesh.instanceMatrix, this.mesh.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
    Object.assign(this.mesh, { count: 0, visible: false, frustumCulled: false, castShadow: !!shade, receiveShadow: true });
    if (!shade) return;
    this.mesh.customDepthMaterial = shade as THREE.MeshDepthMaterial;
    this.mesh.onBeforeShadow = (_r, _o, _c, s) => { const half = (s as THREE.OrthographicCamera).right; this.mesh.count = this.upTo[half < 20 ? 0 : half < 100 ? 1 : 2]; };
    this.mesh.onAfterShadow = () => { this.mesh.count = 0; };
  }
  get full() { return this.n >= this.max; }
  /** d, i: where it stands in a list of dressed plants. Cards use the trunk thickness slot for their range. */
  add(d: Float32Array, i: number, swap: number, second: number, version = 0, end = 0) {
    const same = SAME[d[i + 6]], even = same.bright[version], o = this.n * 3, q = this.n++ * 4, c = this.mesh.instanceColor!.array as Float32Array, w = this.own.array as Float32Array;
    place(this.mesh.instanceMatrix.array as Float32Array, this.n - 1, d[i], d[i + 1], d[i + 2], d[i + 3], 0, d[i + 5], 0, d[i + 4] / d[i + 5]);
    c[o] = d[i + 7] * even; c[o + 1] = d[i + 8] * even; c[o + 2] = d[i + 9] * even; w[q] = swap; w[q + 1] = second; w[q + 2] = d[i + 11] * 0.99 + Math.round((1 - same.thin[version]) * 32); w[q + 3] = version === 3 ? end : d[i + 17];
  }
  done() {
    this.mesh.visible = this.n > 0;
    if (!this.mesh.castShadow) this.mesh.count = this.n;
    if (this.n) for (const a of [this.own, this.mesh.instanceMatrix, this.mesh.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  close() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

/** Numbers of a dressed plant: x, y, z, turn, how much higher and wider than its model, which look, red, green, blue, moss, a number of its own, and its size in metres. Then what frame() remembers:
 * the version you see, the one that takes its place, how far that has come (0 none), and in which picture it was last seen. Last how much thicker its trunk is than that of the model. */
const N = 18;
/** From so many times its size on a plant is drawn with fewer leaves, with a few large cards, as a picture; but never closer or farther than so many metres. */
export const STEPS = [[7, 2.1, 28], [15, 4.4, 85], [30, 7, 200]] as const;
const WALK = 12, AFAR = 420;
/** For each look: how bright the leaves of each version are, how much sun comes through them, and how much of its shadow is there. */
export const SAME = NAMES.map((n) => { const e = EVEN[n] ?? []; return { bright: [1, e[0] ?? 1, e[1] ?? 1, e[2] ?? 1], thin: [1, e[3] ?? 1, e[4] ?? 1, e[5] ?? 1], shadow: [1, e[6] ?? 1, 0, e[7] ?? 1] }; });

export class Flora {
  /** Leafless trees in winter. */ twigs?: import('../twigs').Twigs;
  private joined = false; private short = false; private sorted = false; private view = new THREE.Frustum(); private eye = new THREE.Vector3();
  readonly group = new THREE.Group();
  /** The simple trees are no longer needed. */ there = false;
  private s?: Stock; private stop: () => void; private cards!: Herd; private near!: Herd; /** Cards that throw the shadows of trees far off. */ private dark!: Herd; private levels: Herd[][] = []; private casters: Herd[][] = [];
  private coats = new WeakMap<Float32Array, Float32Array>();
  /** Plants that may change their version before the next update: the list each is in, and its place there. */ private lists: Float32Array[] = []; private spots: number[] = []; private some = 0;
  /** Less in thick woods, so that the number of leaves stays about the same. */ private detail = small() ? 0.6 : 1;
  /** How many pictures there have been. */ private now = 1;
  private frustum = new THREE.Frustum(); private m4 = new THREE.Matrix4(); private ball = new THREE.Sphere();

  /** again: the trees have to be sorted anew. */
  constructor(private region: Region, private again: () => void) {
    this.stop = stock((s) => {
      this.s = s;
      this.levels = s.shapes.map((l, k) => l.map((g, j) => new Herd(g, s.skins[k], [70, 420, 1500][j])));
      this.casters = s.shapes.map((l, k) => [1, 2].map((j) => new Herd(l[j], s.skins[k], j === 1 ? 160 : 400, s.shade)));
      const card = new THREE.PlaneGeometry(2, 2);
      this.cards = new Herd(card, region.alpine ? s.far.stand : s.far.material, small() ? 9000 : 22000); this.near = new Herd(card, s.far.material, 3000); this.dark = new Herd(card, s.far.material, 8000, s.far.shade);
      this.group.add(this.cards.mesh, this.near.mesh, this.dark.mesh, ...[...this.levels, ...this.casters].flat().map((h) => h.mesh));
      if (s.ready) { shared.come.value = 2; this.there = true; again(); }
    });
  }
  get on() { return !!this.s?.ready; }
  /** Whether there is a scanned plant for this kind of TREE. surveyed: somebody has named its species. Then the slim ones are conifers of the north and not those of the Mediterranean. */
  covers(kind: number, surveyed = false) { return kind === TREE.leaf || kind === TREE.fir || kind === TREE.tall || kind === TREE.pine || (surveyed && kind === TREE.cypress); }

  /** How everything in a list looks. It never changes, so it is worked out once. */
  private coat(a: Float32Array, wide: number, garden: boolean, species?: readonly string[]): Float32Array {
    const have = this.coats.get(a);
    if (have) return have;
    const out = new Float32Array((a.length / wide) * N), d: Dress = { look: 0, high: 0, wide: 0, tint: new THREE.Color(), moss: 0 };
    let o = 0;
    for (let i = 0; i < a.length; i += wide) {
      const x = a[i], z = a[i + 2], gx = wide > 10 ? a[i + 10] : x, gz = wide > 10 ? a[i + 11] : z; let turn = a[i + 5], thin;
      if (garden) {
        turn = a[i + 3];
        const kind = a[i + 6], seed = a[i + 7], own = (Math.abs(turn * 7.31) + seed) % 1;
        thin = seed;
        if (this.region.snow && kind !== PLOT.bush) continue;
        if (kind !== PLOT.bush && kind !== PLOT.bloom && kind !== PLOT.fern) continue;
        const name: LookName = kind === PLOT.fern ? 'fern' : (seed * 23) % 1 < 0.55 ? 'shrub' : 'bush', l = LOOKS[name], high = a[i + 5] * (name === 'fern' ? 1 : 1.12) * (0.85 + own * 0.35);
        d.look = NAMES.indexOf(name); d.high = high; d.wide = (l.wide * high) / l.high * (name === 'fern' ? 1 : 1.15); d.tint.set(l.tint[Math.floor(own * l.tint.length)]).multiplyScalar(0.85 + ((own * 13) % 1) * 0.3); d.moss = 0;
      } else {
        thin = (Math.abs(gx * 3.17 + gz * 5.71) + turn) % 1;
        // A tree that came late grows (sprout.ts), but is the same tree from the start.
        const known = wide > 6 && a[i + 6] >= 0, part = known ? Math.min(1, (a[i + 3] * FORM[a[i + 4]][0]) / a[i + 7]) : 1;
        if (!dress(d, this.region, a[i + 4], a[i + 3], gx, gz, turn, species && known ? species[a[i + 6]] : undefined, known ? a[i + 7] : 0, known ? a[i + 8] / part : 0)) continue;
        if (part < 0.995) { d.high *= part; d.wide *= part; }
      }
      const l = LOOKS[NAMES[d.look]], own = !garden && wide > 6 && a[i + 6] >= 0 && a[i + 9] > 0 && l.girth ? a[i + 9] / 2 / Math.sqrt(l.stems!) / (d.wide / l.wide) : 0;
      // Within reason: boughs and roots are made for the trunk of the model.
      const thicker = own ? Math.min(1.7, Math.max(0.6, own / l.girth!)) * l.girth! - l.girth! : 0;
      out.set([x, a[i + 1] - (garden ? 0 : 0.06), z, turn, d.high / l.high, d.wide / l.wide, d.look, d.tint.r, d.tint.g, d.tint.b, d.moss, thin, Math.max(d.high, d.wide * 1.5), 0, 0, 0, 0, thicker], o); o += N;
    }
    const cut = out.slice(0, o);
    this.coats.set(a, cut);
    return cut;
  }

  /** Sorts all plants around p anew. trees, yard: blocks of them, the nearest first. wide: how many numbers a tree has there. */
  sort(p: THREE.Vector3, high: boolean, trees: [number, Float32Array][], yard: [number, Float32Array][], reach: number, wide = 6, species?: readonly string[]) {
    if (!this.on) return;
    const { cards, casters } = this, walk = high ? 60 : WALK, m = lit.all, R = LIT.right * 4, U = LIT.up * 4, S = LIT.sun * 4, throwers: number[][] = [[], [], []], from: Float32Array[][] = [[], [], []];
    const pa = p.x * m[R] + p.y * m[R + 1] + p.z * m[R + 2], pb = p.x * m[U] + p.y * m[U + 1] + p.z * m[U + 2], pd = p.x * m[S] + p.y * m[S + 1] + p.z * m[S + 2];
    let close = 0, far = 0;
    for (const [away, a] of trees) if (away < AFAR) close += a.length / wide; else far += a.length / wide;
    const share = Math.min(1, Math.max(0, cards.max - close) / Math.max(1, far));
    cards.n = 0; this.some = 0; this.short = reach < AFAR; this.sorted = true;
    for (const [blocks, garden] of [[trees, false], [yard, true]] as const) for (const [away, a] of blocks) {
      const d = this.coat(a, garden ? 8 : wide, garden, species);
      for (let i = 0; i < d.length; i += N) {
        const flat = Math.hypot(d[i] - p.x, d[i + 2] - p.z), size = d[i + 12];
        if (flat > reach || (away >= AFAR && flat >= AFAR && (d[i + 11] * 61) % 1 >= share)) continue;
        const dist = Math.hypot(flat, d[i + 1] + size * 0.5 - p.y);
        if (dist > this.step(2, size) * 1.08 + walk) {
          // Let individual crowns give way to the continuous canopy at different distances.
          const end = this.short ? reach * (.68 + .32 * d[i + 11]) : 0;
          if (!cards.full && dist < Math.min(end || Infinity, LOOKS[NAMES[d[i + 6]]].end ?? Infinity) + walk) cards.add(d, i, 2, d[i + 6], 3, end);
        } else { this.lists[this.some] = d; this.spots[this.some++] = i; }
        // Which shadow maps does its shadow reach? They lie across the light. The rider moves on before this is worked out again, and the maps lie a little ahead.
        if (flat > 420 || (garden && flat > 60)) continue;
        const a0 = Math.abs(d[i] * m[R] + d[i + 1] * m[R + 1] + d[i + 2] * m[R + 2] - pa) - size * 0.4, b0 = d[i] * m[U] + d[i + 1] * m[U + 1] + d[i + 2] * m[U + 2] - pb, b1 = b0 + size * m[U + 1], gap = Math.max(a0, b0 > 0 ? b0 : b1 < 0 ? -b1 : 0) - walk;
        if (d[i] * m[S] + d[i + 1] * m[S + 1] + d[i + 2] * m[S + 2] - pd < -330) continue;
        const k = gap < 22 ? 0 : gap < 92 ? 1 : gap < 300 && !garden ? 2 : 3;
        if (k < 3) { throwers[k].push(i); from[k].push(d); }
      }
    }
    const { dark } = this, cards_: [Float32Array, number][] = [], leafy: [Float32Array, number][] = [];
    for (const l of casters) for (const h of l) h.n = 0;
    dark.n = 0;
    for (let k = 0; k < 3; k++) {
      throwers[k].forEach((i, j) => {
        const d = from[k][j], l = casters[d[i + 6]], away = Math.hypot(d[i] - p.x, d[i + 2] - p.z), near = this.step(1, d[i + 12]);
        // Single leaves only where the finest map shows them. In the middle one a card will do from a little farther on.
        const h = k < 1 ? l[away < near * 0.65 && !l[0].full ? 0 : 1] : k < 2 && away < near * 1.2 ? l[1] : null;
        if (h && !h.full) { h.add(d, i, h === l[0] ? 1 : SAME[d[i + 6]].shadow[1], 0); cards_.push([d, i]); if (h === l[0]) leafy.push([d, i]); } else if (k < 2) { if (!dark.full) dark.add(d, i, SAME[d[i + 6]].shadow[3], d[i + 6]); } else cards_.push([d, i]);
      });
      for (const l of casters) { l[0].upTo[k] = k ? 0 : l[0].n; l[1].upTo[k] = k < 2 ? l[1].n : 0; }
      // Those with every leaf in the finest map have fewer in the middle one.
      if (!k) for (const [d, i] of leafy) { const h = casters[d[i + 6]][1]; if (!h.full) h.add(d, i, SAME[d[i + 6]].shadow[1], 0); }
      if (k < 2) dark.upTo[k] = dark.n;
    }
    // The widest map gets a card for every tree: nothing in it is finer than a bough.
    for (const [d, i] of cards_) if (!dark.full) dark.add(d, i, SAME[d[i + 6]].shadow[3], d[i + 6]);
    dark.upTo[2] = dark.n;
    for (const l of casters) for (const h of l) h.done();
    dark.done();
    cards.done();
    const most = small() ? 900 : 2600, want = Math.min(small() ? 0.6 : 1, Math.max(0.3, this.detail * Math.sqrt(most / Math.max(1, this.some))));
    this.detail += Math.max(-0.04, Math.min(0.04, want - this.detail));
  }
  private step(k: number, size: number) { return Math.min(STEPS[k][2], Math.max(STEPS[k][0], STEPS[k][1] * size)) * this.detail; }

  /** On a mountain put the bare winter silhouettes in the same draw as the firs.
   * Keep the crossed branches in the shadow maps. */
  winter(reach: number) {
    const { s, cards, twigs } = this;
    this.joined = false;
    if (!this.short || !s?.ready || !twigs || cards.max - cards.n < twigs.far.n) return;
    this.joined = true;
    const { far, rooms } = twigs, a = far.mesh.instanceMatrix.array, b = far.own!.array;
    s.far.bare.value = twigs.profile; s.far.frames.value = twigs.frames;
    for (let i = 0; i < far.n; i++) {
      const j = i * 16, k = b[i * 3], l = rooms[k], n = cards.n++;
      const wide = Math.hypot(a[j], a[j + 2]) * l.wide, high = a[j + 5] * l.high;
      place(cards.mesh.instanceMatrix.array as Float32Array, n, a[j + 12], a[j + 13], a[j + 14], 0, 0, wide, 0, high / wide);
      cards.own.setXYZW(n, b[i * 3 + 1], -1 - k, b[i * 3 + 2], reach);
      cards.mesh.instanceColor!.copyAt(n, far.mesh.instanceColor!, i);
    }
    cards.done(); far.mesh.count = 0;
  }

  /** With a short horizon the near blocks hold the whole wood. Put the
   * visible trees first, keeping all the rest for shadows and turns.
   * Leave the start of the winter list in place for the street shadow. */
  private face(h: Herd | import('../many').Many, eye: THREE.Vector3, first = 0, bare?: { high: number; wide: number }[]) {
    const { mesh } = h, a = mesh.instanceMatrix.array, own = h.own!, { ball } = this;
    let n = Math.min(first, h.n), changed = false;
    for (let i = n; i < h.n; i++) {
      const k = i * 16, kind = own.array[i * own.itemSize + 1], l = bare ? bare[own.array[i * 3]] : kind < 0 ? null : LOOKS[NAMES[kind]];
      const y = (l?.high ?? 1) * a[k + 5] * .5, w = (l?.wide ?? 1) * Math.sqrt(a[k] ** 2 + a[k + 2] ** 2);
      ball.center.set(a[k + 12], a[k + 13] + y, a[k + 14]);
      ball.radius = Math.max(y * 1.6, w * 2) + 1 + .005 * eye.distanceTo(ball.center);
      if (!this.frustum.intersectsSphere(ball)) continue;
      if (i !== n) {
        changed = true;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor!, own]) {
          const b = attr.array, size = attr.itemSize, from = i * size, to = n * size;
          for (let j = 0; j < size; j++) { const v = b[from+j]; b[from+j] = b[to+j]; b[to+j] = v; }
        }
      }
      n++;
    }
    if (changed) h.done();
    mesh.count = n;
  }

  /** Once for each picture: picks the version of every plant nearby. Those behind you are left out. */
  frame(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, dt: number) {
    const s = this.s;
    if (!s) return;
    // The cards are pictures drawn on the GPU. After context loss use the simple trees until they are drawn again.
    if (s.taken > 0 && !r.properties.has(s.far.all)) {
      s.taken = -1; s.warm = undefined; s.ready = this.there = false;
      shared.come.value = 0; this.again();
    }
    this.group.visible = s.ready;
    if (!s.ready) return this.prepare(r, camera, s);
    if (shared.come.value < 2) { shared.come.value += dt / 1.4; if (shared.come.value >= 1) { shared.come.value = 2; this.there = true; this.again(); } }
    else if (!this.there) { this.there = true; this.again(); }
    const { levels, near, ball } = this, c = camera.matrixWorld.elements, cx = c[12], cy = c[13], cz = c[14];
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (this.short) {
      // A metre of travel and .005 radians of turn fit in the extra margin above.
      const { eye } = this;
      if (this.sorted || this.frustum.planes.some((p, i) => {
        const q = this.view.planes[i];
        return p.normal.distanceToSquared(q.normal) > .005 ** 2 || Math.abs(p.distanceToPoint(eye) - q.distanceToPoint(eye)) > 1;
      })) {
        this.sorted = false; this.view.copy(this.frustum); eye.set(cx, cy, cz);
        this.face(this.cards, eye);
        if (this.twigs && !this.joined) this.face(this.twigs.far, eye, this.twigs.street, this.twigs.rooms);
      }
    }
    for (const l of levels) for (const h of l) h.n = 0;
    near.n = 0; this.now++;
    for (let q = 0; q < this.some; q++) {
      const d = this.lists[q], i = this.spots[q], size = d[i + 12];
      ball.center.set(d[i], d[i + 1] + size * 0.5, d[i + 2]); ball.radius = size * 0.72;
      if (!this.frustum.intersectsSphere(ball)) continue;
      const dist = Math.hypot(d[i] - cx, d[i + 1] + size * 0.4 - cy, d[i + 2] - cz), k = d[i + 6], end = LOOKS[NAMES[k]].end;
      if (end && dist > end) continue;
      // The version changes in half a second, so that nothing stays half changed when you stop. What was out of sight changes at once, and nothing goes to and fro at the same place.
      const fresh = d[i + 16] !== this.now - 1, have = d[i + 13];
      let v = 0;
      for (; v < 3; v++) if (dist < this.step(v, size) * (fresh ? 1 : have <= v ? 1.05 : 0.95)) break;
      d[i + 16] = this.now;
      if (fresh) { d[i + 13] = v; d[i + 15] = 0; }
      else if (d[i + 15] > 0) { d[i + 15] += dt * 2; if (d[i + 15] >= 1) { d[i + 13] = d[i + 14]; d[i + 15] = 0; } }
      else if (v !== have) { d[i + 14] = v; d[i + 15] = 0.01; }
      const t = d[i + 15];
      const put = (v: number, swap: number) => { while (v < 3 && levels[k][v].full) v++; const h = v < 3 ? levels[k][v] : near; if (!h.full) h.add(d, i, swap, v < 3 ? d[i + 10] : k, v); };
      if (t > 0) { put(d[i + 13], -t); put(d[i + 14], t); } else put(d[i + 13], 2);
    }
    for (const l of levels) for (const h of l) h.done();
    near.done();
  }
  /** Takes the pictures of all plants, one plant each time, and has the graphics card get everything ready before it is shown. */
  private prepare(r: THREE.WebGLRenderer, camera: THREE.Camera, s: Stock) {
    // The first tree may have to wait several frames for both shaders.
    if (s.taken < 0) {
      s.warm ??= s.far.prepare(r, s.shapes[0][0]).catch(() => {}).then(() => { s.taken = 0; s.warm = undefined; });
      return;
    }
    if (s.taken < NAMES.length) { s.far.take(r, s.taken, s.shapes[s.taken][0]); s.taken++; return; }
    if (s.warm) return;
    s.far.done();
    let top: THREE.Object3D = this.group;
    while (top.parent) top = top.parent;
    // Shaders depend on where the picture goes, so a picture like that of the game is named here.
    const was = r.getRenderTarget(), some = new THREE.Group(), to = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType });
    for (const h of [this.levels[0][0], this.cards, ...(this.region.alpine ? [this.near] : [])]) some.add(new Herd(h.mesh.geometry, h.mesh.material, 1).mesh);
    for (const m of some.children) { m.visible = true; m.receiveShadow = true; }
    r.setRenderTarget(to);
    // A tree throws three kinds of shadow. Leaves and cards have holes, bark has none.
    const scene = top as THREE.Scene, fog = scene.fog;
    scene.fog = null;
    try {
      for (const [mesh, shade] of [[this.cards.mesh, s.far.shade], [this.levels[0][0].mesh, s.shade]] as const) {
        const sample = new Herd(mesh.geometry, shade, 1).mesh;
        shade.alphaTest = .5; r.compile(sample, camera, scene);
        if (shade === s.shade) { shade.alphaTest = 0; r.compile(sample, camera, scene); }
      }
    } finally { scene.fog = fog; }
    s.warm = r.compileAsync(some, camera, scene).catch(() => {}).then(() => { to.dispose(); if (s.taken === NAMES.length) { s.ready = true; this.again(); } });
    r.setRenderTarget(was);
  }
  close() { this.stop(); for (const h of [...this.levels, ...this.casters].flat()) h.close(); if (this.s) { this.cards.close(); this.near.close(); this.dark.close(); } this.group.removeFromParent(); }
}
