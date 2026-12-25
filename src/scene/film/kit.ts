import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** How much of the depth range belongs to the city. The land behind it gets the rest, so one depth picture holds both. */
export const SPLIT = 0.9;

const FILL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** The shape that every step is drawn on. A shader also depends on what its shape knows, so whoever gets one ready early has to use this one. */
export const SHEET = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
/** Every step there is, so that the graphics card can be asked for all of them at once. */
export const steps = new Set<FullScreenQuad>();

/** One step of the work on the finished picture: a shader that runs over all of it. */
export class Pass {
  readonly quad: FullScreenQuad; readonly on: Record<string, THREE.IUniform>;
  constructor(uniforms: Record<string, THREE.IUniform>, fragmentShader: string, vertexShader = FILL) {
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    m.onBeforeCompile = () => {}; // it has one output only, see marks.ts
    this.on = uniforms;
    this.quad = new FullScreenQuad(m); steps.add(this.quad);
  }
  get look() { return this.quad.material as THREE.ShaderMaterial; }
  run(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) { r.setRenderTarget(to); this.quad.render(r); }
  close() { steps.delete(this.quad); this.look.dispose(); this.quad.dispose(); }
}

/** Two pictures that take turns: the one before is read while the new one is drawn. */
export class Pair {
  now: THREE.WebGLRenderTarget; was: THREE.WebGLRenderTarget;
  constructor(o: THREE.RenderTargetOptions) { this.now = new THREE.WebGLRenderTarget(4, 4, o); this.was = new THREE.WebGLRenderTarget(4, 4, o); }
  turn() { [this.now, this.was] = [this.was, this.now]; }
  size(w: number, h: number) { this.now.setSize(w, h); this.was.setSize(w, h); }
}

/** Whether x is a number that can be kept: neither broken (NaN) nor endless. Whatever the next frame reads again has to pass this when it is written, for a broken point never heals: even none of it, 0 * NaN, is broken, and each blur spreads it. It looks at the bits, because compilers take it for granted that x >= 0. or x < 0. */
export const SOUND = 'bool sound(float x) { return (floatBitsToUint(x) & 0x7f800000u) != 0x7f800000u; } bool sound(vec3 c) { return sound(c.r + c.g + c.b); }';

/** Where a point of the picture lies in front of the camera, from its depth. */
export const WHERE = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec4 uLens, uLensFar; // 1 / P00, 1 / P11, P22, P32
float away(float d) { return d < ${SPLIT} ? uLens.w / (d * ${(2 / SPLIT).toFixed(6)} - 1. + uLens.z) : uLensFar.w / ((d - ${SPLIT}) * ${(2 / (1 - SPLIT)).toFixed(6)} - 1. + uLensFar.z); }
vec3 place(vec2 uv, float d) { float z = away(d); return vec3((uv * 2. - 1.) * uLens.xy * z, -z); }`;

/** Pictures of half the width see one point in four, another one in each frame: which one of the whole picture is it? */
export const HALF = /* glsl */ `
uniform ivec2 uOdd; uniform vec2 uIn;
ivec2 whole_(ivec2 h) { return min(h * 2 + uOdd, ivec2(uIn) - 1); }
// Three numbers by chance, others in each frame. Any four by four points have sixteen that are spread evenly, and that many are smoothed afterwards. So no pattern is left, not even on a road that rushes past.
vec3 luck_(float n) { ivec2 g = ivec2(gl_FragCoord.xy) & 3; return fract((float(g.x + g.y * 4) + 16. * mod(n, 64.) + .5) * vec3(.8191725, .6710436, .5497005)); }`;

/** Noise that is even all over the picture. n: another pattern for each frame. */
export const SIFT = /* glsl */ `
float sift(vec2 p, float n) { p += 5.588238 * mod(n, 64.); return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

/** How long the graphics card works, where the browser tells. Several steps can be timed one after the other. */
export class Clock {
  private gl: WebGL2RenderingContext; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private open: { q: WebGLQuery; name: string }[] = []; private free: WebGLQuery[] = []; private busy = false;
  /** Milliseconds by name, smoothed. */ readonly ms: Record<string, number> = {}; /** The shortest times: what the work costs when nobody else uses the card. */ readonly best: Record<string, number> = {};
  constructor(r: THREE.WebGLRenderer) { this.gl = r.getContext() as WebGL2RenderingContext; this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); }
  get works() { return !!this.ext; }
  start(name: string) {
    if (!this.ext || this.busy || this.open.length > 60) return;
    const q = this.free.pop() ?? this.gl.createQuery()!;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.busy = true; this.open.push({ q, name });
  }
  stop() { if (this.ext && this.busy) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.busy = false; } }
  read() {
    if (!this.ext) return;
    const gl = this.gl, broken = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.open.length && gl.getQueryParameter(this.open[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, name } = this.open.shift()!, t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      this.free.push(q);
      if (broken) continue;
      this.ms[name] = this.ms[name] === undefined ? t : this.ms[name] + (t - this.ms[name]) * 0.08;
      this.best[name] = Math.min(this.best[name] ?? 1e9, t);
    }
  }
}
