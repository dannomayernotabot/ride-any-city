import * as THREE from 'three';
import type { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RELIEF, type TileData } from '../shared/types';
import { APART, kept, LEVELS, LIT, lit, POINTS } from './light';
import { Lamps, lightsOf } from './lamps';
import { reflectTown } from './mirror';
import { draw, pass } from './shade';

// Works out how light spreads between the houses. The workers say how high everything is (worker/relief.ts). From that the graphics card finds, for a grid of points around the rider
// at four heights, how much of the sky can be seen and from which side, and how much light the ground and the walls all around throw back. It does so a little at a time, in the background.

interface Block extends Pick<TileData, 'x' | 'z' | 'size' | 'faces' | 'trees' | 'forms'> { cells: number; heights: THREE.DataTexture; relief: THREE.DataTexture; lights: Float32Array }
const blocks = new Map<string, Block>();
/** Not on the graphics card yet. One goes there with each picture. */
let fresh: Block[] = [];
/** Counts up when a square comes or goes. */
export const town = { version: 0 };
const plain = (data: Float32Array | Uint8Array, n: number, format: THREE.PixelFormat, type: THREE.TextureDataType) => Object.assign(new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, n, n, format, type), { needsUpdate: true });
/** A square of the map has been built. */
export function stand(d: TileData) {
  if (!d.relief) return;
  vanish(d.key);
  const b = { x: d.x, z: d.z, size: d.size, faces: d.faces, trees: d.trees, forms: d.forms, cells: d.cells, heights: plain(d.heights, d.cells + 1, THREE.RedFormat, THREE.FloatType), relief: plain(d.relief, RELIEF, THREE.RGBAFormat, THREE.UnsignedByteType), lights: lightsOf(d) };
  blocks.set(d.key, b); fresh.push(b);
  d.relief = undefined;
  town.version++;
}
export function vanish(key: string) {
  const b = blocks.get(key);
  if (!b) return;
  b.heights.dispose(); b.relief.dispose(); blocks.delete(key); fresh = fresh.filter((f) => f !== b);
  town.version++;
}

/** Lamps that belong to a model and are not on the map, each with the numbers of lightsOf. Without a list they go out for good. */
const lent = new Map<object, Float32Array>();
export function lend(who: object, lamps?: number[]) { if (lamps) lent.set(who, new Float32Array(lamps)); else if (!lent.delete(who)) return; town.version++; }

/** Side of one step in the map of long shadows of the whole town, in metres. */
const FAR = 16, SLICES = 16;
const target = (w: number, h: number, more: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, GLSL3 = { glslVersion: THREE.GLSL3 };
const uniforms = (q: FullScreenQuad) => (q.material as THREE.ShaderMaterial).uniforms;

export class Surroundings {
  private jobs: (() => void)[] = []; private seen = -1; private bright = -1; private wait = 0; private at = new THREE.Vector2(1e9, 0); private wideAt = new THREE.Vector2(1e9, 0); private known = 0;
  private relief = [target(POINTS, POINTS, { count: 2, ...nearest }), target(POINTS, POINTS, { count: 2, ...nearest })];
  private rough = [0, 1].map(() => target(POINTS, POINTS, { format: THREE.RedFormat }));
  private draft = target(POINTS * 2, POINTS * 2, { count: 3, ...nearest });
  private lay: FullScreenQuad; private start: FullScreenQuad; private stretch: FullScreenQuad; private keep: FullScreenQuad; private trace: FullScreenQuad; private hand: FullScreenQuad;
  /** Milliseconds of the main thread for one round, for the checks. */ took = 0;

  private lamps: Lamps;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.lamps = new Lamps(renderer);
    for (const r of [...this.relief]) r.textures[1].type = THREE.UnsignedByteType;
    // One square of the map drawn into the picture of heights: ground, house and tree in metres, and the colour.
    this.lay = pass({ tHeights: { value: null }, tRelief: { value: null }, uBlock: { value: new THREE.Vector4() }, uFrame: { value: new THREE.Vector4() } }, /* glsl */ `
      precision highp sampler2D; in vec2 vUv; layout(location = 0) out vec4 oHigh; layout(location = 1) out vec4 oHue; uniform sampler2D tHeights, tRelief; uniform vec4 uBlock, uFrame; // x, z, size, cells; x, z, size, base
      vec4 one(ivec2 p) { return texelFetch(tRelief, clamp(p, ivec2(0), ivec2(${RELIEF - 1})), 0) * 255.; }
      void main(){
        vec2 u = (uFrame.xy + vUv * uFrame.z - uBlock.xy) / uBlock.z; if (any(lessThan(u, vec2(0.))) || any(greaterThanEqual(u, vec2(1.)))) discard;
        ivec2 p = ivec2(u * ${RELIEF}.); vec4 r = one(p);
        // From afar one point stands for several, and the highest of them counts.
        if (uFrame.z / ${POINTS}. > 9.) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 q = one(p + ivec2(i, j) * 2); if (q.r > r.r) r = vec4(q.r, r.g, q.ba); r.g = max(r.g, q.g); }
        vec2 g = u * uBlock.w, f = fract(g); ivec2 o = ivec2(g);
        float y = mix(mix(texelFetch(tHeights, o, 0).r, texelFetch(tHeights, o + ivec2(1, 0), 0).r, f.x), mix(texelFetch(tHeights, o + ivec2(0, 1), 0).r, texelFetch(tHeights, o + 1, 0).r, f.x), f.y);
        float c = r.b * 256. + r.a; vec3 hue = vec3(floor(c / 2048.) / 31., floor(mod(c, 2048.) / 32.) / 63., mod(c, 32.) / 31.);
        oHigh = vec4(y - uFrame.w, r.r * r.r / 65025. * 480., r.g * .25, 1.); oHue = vec4(hue, 1.);
      }`, GLSL3);
    // How high the shadow of anything reaches: each step looks twice as far towards the sun as the one before.
    this.start = pass({ tHigh: { value: null } }, 'varying vec2 vUv; uniform sampler2D tHigh; void main(){ vec4 h = texture2D(tHigh, vUv); gl_FragColor = vec4(h.a > .5 ? h.r + max(h.g, h.b * .8) : -900., 0., 0., 1.); }');
    this.stretch = pass({ tPic: { value: null }, uWay: { value: new THREE.Vector2() }, uDrop: { value: 0 }, tWide: { value: null }, uInWide: { value: new THREE.Vector4() } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic, tWide; uniform vec2 uWay; uniform float uDrop; uniform vec4 uInWide;
      void main(){ vec2 u = vUv + uWay; float own = texture2D(tPic, vUv).r, o; if (u == clamp(u, vec2(0.), vec2(1.))) o = texture2D(tPic, u).r; else { vec2 v = uInWide.xy + u * uInWide.z; o = uInWide.z > 0. && v == clamp(v, vec2(0.), vec2(1.)) ? texture2D(tWide, vec2(.5 + v.x * .5, v.y)).r + uInWide.w : -900.; } gl_FragColor = vec4(max(own, o - uDrop), 0., 0., 1.); }`);
    this.keep = pass({ tPic: { value: null } }, 'varying vec2 vUv; uniform sampler2D tPic; void main(){ gl_FragColor = texture2D(tPic, vUv); }');
    const n = (v: number) => v.toFixed(3), DIRS = 16, FROM = [1, 2, 3, 4, 5.5, 7.5, 10, 13.5, 18, 25, 35, 50, 72, 104];
    // From one point, look in sixteen directions and go along the ground. Whatever stands higher than all before it is seen between the two slopes.
    this.trace = pass({ tHigh: { value: null }, tHue: { value: null }, tLong: { value: null }, uSun: { value: new THREE.Vector3() }, uPower: { value: new THREE.Vector3() }, uTop: { value: new THREE.Vector3() }, uLow: { value: new THREE.Vector3() }, uGlow: { value: 0 } }, /* glsl */ `
      precision highp float; precision highp sampler2D; layout(location = 0) out vec4 oOpen; layout(location = 1) out vec4 oBack; layout(location = 2) out vec4 oWay;
      uniform sampler2D tHigh, tHue, tLong; uniform vec3 uSun, uPower, uTop, uLow; uniform float uGlow;
      const float FAR_[${FROM.length}] = float[](${FROM.map((v) => n(v)).join(', ')}); const float LEVEL[4] = float[](${LEVELS.map((v) => n(v)).join(', ')});
      float sin_(float slope) { return slope / sqrt(1. + slope * slope); }
      /** Part of a slice of the sphere between two heights, seen along it. */
      float lean(float s) { s = clamp(s, -1., 1.); return .5 * (asin(s) + s * sqrt(max(0., 1. - s * s))); }
      void main(){
        vec2 p = gl_FragCoord.xy, quad = floor(p / ${n(POINTS)}); vec2 c = (p - quad * ${n(POINTS)}) / ${n(POINTS)}; float up = LEVEL[int(quad.x + quad.y * 2.)]; vec4 own = texture(tHigh, c); float ground = own.r;
        // Inside a house: stand beside it instead.
        if (own.g > up) { vec2 to = c; float best = 9.; for (int i = 0; i < 24; i++) { float a = float(i) * .7854, r = 1. + floor(float(i) / 8.); vec2 u = c + vec2(cos(a), sin(a)) * r * 1.2 / ${n(POINTS)}; vec4 h = texture(tHigh, u); if (h.g < up && r < best) { best = r; to = u; } } if (best < 8.) { c = to; own = texture(tHigh, c); } else own.r += own.g; }
        float eye = own.r + up; vec4 open = vec4(0.); vec3 back = vec3(0.), way = vec3(0.), skyE = (uTop + uLow) * 1.57;
        // Trees are counted apart from houses, since leaves themselves get more light than the ground below them.
        float under = own.b > up ? .92 : 1., some = 0., total = 0.;
        for (int k = 0; k < ${DIRS}; k++) {
          float a = (float(k) + .5) * ${n((Math.PI * 2) / DIRS)}; vec2 d = vec2(cos(a), sin(a)); float low = -40., leaves = -40., many = 0., was = texture(tLong, c).r; vec3 dirt = texture(tHue, c).rgb;
          for (int i = 0; i < ${FROM.length}; i++) {
            float t = FAR_[i] * ${n(APART)}; vec2 u = c + d * FAR_[i] / ${n(POINTS)}; if (u != clamp(u, vec2(0.), vec2(1.))) break;
            vec4 h = texture(tHigh, u); vec3 hue = texture(tHue, u).rgb; float dark = texture(tLong, u).r, flat_ = (h.r - eye) / t, top = (h.r + h.g - eye) / t;
            if (h.g < 1.5) { dirt = hue; top = flat_; }
            if (flat_ > low) { // ground
              float s0 = sin_(low), s1 = sin_(flat_), m = (s0 + s1) * .5, lit_ = 1. - smoothstep(-.2, 1.6, dark - h.r); vec3 L = dirt * dirt * (uPower * uSun.y * lit_ + skyE * .75) * .3183 * (s1 - s0);
              back += L; way += dot(L, vec3(.3, .59, .11)) * vec3(d.x * sqrt(1. - m * m), m, d.y * sqrt(1. - m * m)); low = flat_;
            }
            if (top > low) { // the wall of a house
              float s0 = sin_(low), s1 = sin_(top), m = (s0 + s1) * .5, y = eye + t * m / sqrt(1. - m * m), lit_ = smoothstep(-1.5, 1.5, y - was) * max(0., -dot(d, uSun.xz)); vec3 L = hue * hue * (uPower * lit_ + skyE * .42) * .3183 * (s1 - s0);
              back += L; way += dot(L, vec3(.3, .59, .11)) * vec3(d.x * sqrt(1. - m * m), m, d.y * sqrt(1. - m * m)); low = top;
            }
            if (h.b > 1.) { float s = (h.r + h.b - eye) / t; if (s > low) { leaves = max(leaves, s); many += i < 4 ? 1. : 2.; } }
            was = dark;
          }
          if (low < 0.) { vec3 L = dirt * dirt * (uPower * uSun.y * .6 + skyE * .75) * .3183 * -sin_(low); back += L; way.y += dot(L, vec3(.3, .59, .11)) * sin_(low) * .5; low = 0.; }
          float s0 = sin_(low), s1 = max(s0, sin_(leaves)), thin = max(exp(-.35 * many), .62); vec2 m = vec2(.5 * (s0 + 1.), 0.); m.y = sqrt(1. - m.x * m.x);
          // The sky is brighter on the side of the sun.
          float glow = 1. + uGlow * pow(max(dot(normalize(vec3(d.x * m.y, m.x, d.y * m.y)), uSun), 0.), 4.); vec3 at = vec3(d.x, 0., d.y);
          float A = s1 - s0, B = 1. - s1; open.w += (A + B) * glow; some += (A * thin + B) * under; total += A + B;
          open.xyz += glow * (at * (lean(1.) - lean(s0)) + vec3(0., .5, 0.) * (1. - s0 * s0));
          // In a closed wood most of the light is what sunny crowns let through and pass on.
          vec3 green = vec3(.12, .15, .05) * (skyE + uPower * .5) * .3183 * (A * (1. - thin) + (1. - under) * 1.8); back += green; way += dot(green, vec3(.3, .59, .11)) * vec3(0., .6, 0.);
        }
        float all = dot(back, vec3(.3, .59, .11)); oOpen = open / ${n(DIRS)}; oBack = vec4(back / ${n(DIRS)}, some / max(total, 1e-4)); oWay = vec4(way / max(all, 1e-5), ground);
      }`, GLSL3);
    this.hand = pass(Object.fromEntries([0, 1, 2].map((i) => [`t${i}`, { value: this.draft.textures[i] }])), /* glsl */ `
      precision highp sampler2D; in vec2 vUv; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; uniform sampler2D t0, t1, t2;
      void main(){ o0 = texture(t0, vUv); o1 = texture(t1, vUv); o2 = texture(t2, vUv); }`, GLSL3);
  }

  /** The sun or the sky has changed. */
  relight() { this.bright++; }
  private lightNo = -1;
  /** One step of the work, if there is any. */
  update(x: number, z: number, ground: number, dt: number) {
    if (lit.all[LIT.lamps * 4 + 3] > 0) this.lamps.move(x, z);
    const next = fresh.shift(), near = LIT.near * 4 + 3;
    if (next) { this.renderer.initTexture(next.heights); this.renderer.initTexture(next.relief); }
    reflectTown(blocks.values(), blocks.size ? this.seen : -1, x, z, ground, lit.all[near]);
    if (!blocks.size) { if (this.known) { this.known = this.jobs.length = 0; lit.all[near] = lit.all[LIT.wide * 4 + 3] = 0; this.at.set(1e9, 0); } return; }
    // The first time it comes in softly while the camera is still on its way down.
    if (this.known && lit.all[near] < 1) lit.all[near] = Math.min(1, lit.all[near] + Math.max(dt, 0.004) * 1.5);
    this.wait -= dt;
    const relit = this.lightNo !== this.bright;
    if (relit && this.known) this.jobs.length = 0;
    if (!this.jobs.length && !fresh.length && (relit || (this.seen !== town.version && this.wait < 0) || Math.hypot(x - this.at.x, z - this.at.y) > POINTS * APART * 0.14)) {
      const wide = relit || this.seen !== town.version || Math.hypot(x - this.wideAt.x, z - this.wideAt.y) > 900;
      this.wait = 0.7; this.lightNo = this.bright; this.seen = town.version;
      this.plan(x, z, ground, wide);
      // At another time of day everything changes at once.
      if (relit && this.known) { for (const j of this.jobs) j(); this.jobs.length = 0; }
    }
    const t = performance.now(), job = this.jobs.shift();
    if (job) { job(); this.renderer.setRenderTarget(null); this.took = Math.max(this.took * 0.98, performance.now() - t); }
  }
  private plan(x: number, z: number, ground: number, wide: boolean) {
    const r = this.renderer, run = (q: FullScreenQuad, to: THREE.WebGLRenderTarget) => draw(r, q, to), v = (k: number) => new THREE.Vector3().fromArray(lit.all, k * 4), sun = v(LIT.sun);
    const corner = (half: number, step: number) => [x, z].map((q) => Math.round((q - half) / step) * step) as [number, number];
    const big = POINTS * FAR, fine = POINTS * APART, base = Math.round(ground), [wx, wz] = corner(big / 2, FAR * 4), [nx, nz] = corner(fine / 2, APART * 8), long = kept.long;
    const heights = (to: THREE.WebGLRenderTarget, x0: number, z0: number, size: number) => {
      r.setRenderTarget(to); const was = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(); r.setClearColor(was, alpha);
      const u = uniforms(this.lay); u.uFrame.value.set(x0, z0, size, base);
      for (const b of blocks.values()) if (b.x < x0 + size && b.z < z0 + size && b.x + b.size > x0 && b.z + b.size > z0) { u.tHeights.value = b.heights; u.tRelief.value = b.relief; u.uBlock.value.set(b.x, b.z, b.size, b.cells); run(this.lay, to); }
    };
    /** Leaves the result in rough[0]. */
    const shadows = (from: THREE.WebGLRenderTarget, step: number, size: number, inWide: [number, number, number, number]) => {
      const flat = Math.hypot(sun.x, sun.z) || 1e-3, u = uniforms(this.stretch); uniforms(this.start).tHigh.value = from.textures[0]; run(this.start, this.rough[0]);
      u.tWide.value = long.texture; u.uInWide.value.set(...inWide);
      for (let k = 0; k < 10; k++) { const d = step * 2 ** k * 0.5; u.uWay.value.set((sun.x / flat) * d, (sun.z / flat) * d).divideScalar(size); u.uDrop.value = (d * Math.max(sun.y, 0.02)) / flat; u.tPic.value = this.rough[k % 2].texture; run(this.stretch, this.rough[1 - (k % 2)]); }
    };
    const store = (side: number) => { uniforms(this.keep).tPic.value = this.rough[0].texture; long.viewport.set(side * POINTS, 0, POINTS, POINTS); run(this.keep, long); };
    if (wide) this.jobs.push(() => heights(this.relief[1], wx, wz, big), () => { shadows(this.relief[1], FAR, big, [0, 0, 0, 0]); store(1); lit.set(LIT.wide, wx, wz, 1 / big, 1); lit.all[LIT.base * 4 + 3] = base; this.wideAt.set(x, z); });
    this.jobs.push(
      () => heights(this.relief[0], nx, nz, fine),
      () => { const w = lit.all.subarray(LIT.wide * 4, LIT.wide * 4 + 4); shadows(this.relief[0], APART, fine, [(nx - w[0]) * w[2], (nz - w[1]) * w[2], fine * w[2], lit.all[LIT.base * 4 + 3] - base]); },
      () => { const u = uniforms(this.trace); u.tHigh.value = this.relief[0].textures[0]; u.tHue.value = this.relief[0].textures[1]; u.tLong.value = this.rough[0].texture; u.uSun.value.copy(sun); u.uPower.value.copy(v(LIT.power)); u.uTop.value.copy(v(LIT.top)); u.uLow.value.copy(v(LIT.low)); u.uGlow.value = this.glow; },
    );
    for (let i = 0; i < SLICES; i++) this.jobs.push(() => { const h = (POINTS * 2) / SLICES; this.draft.scissorTest = true; this.draft.scissor.set(0, i * h, POINTS * 2, h); run(this.trace, this.draft); });
    // As the last thing before the change, so that lamps and grid belong to the same square.
    this.jobs.push(() => { if (lit.all[LIT.lamps * 4 + 3] > 0) this.lamps.lay([...lent.values(), ...[...blocks.values()].map((b) => b.lights)], nx, nz, fine, base, this.relief[0].textures[0]); store(0); run(this.hand, kept.around); lit.set(LIT.near, nx, nz, 1 / fine); lit.set(LIT.base, base, POINTS, APART); this.at.set(x, z); this.known++; });
  }
  /** How much brighter the sky is around the sun. */ glow = 1;
}
