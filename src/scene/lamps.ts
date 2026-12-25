import * as THREE from 'three';
import { clamp, type Origin, toLocal } from '../shared/geo';
import type { Region } from '../shared/region';
import { LOOK, type Mark, POLE } from '../shared/roadside';
import type { TileData } from '../shared/types';
import { gridHeight } from '../worker/geom';
import { ALOFT, BEAMS, BEAM, kept, LAMP_AT, LIT, lit, POINTS } from './light';
import { pass, warm } from './shade';

// The lights of the night: street lamps, shop windows and headlights. Each one is painted as a pool of light into a map of the ground, from where all materials read it.
// So any number of them costs a point of the picture no more than one. For each place the map knows the colour of the light and, on average, where it comes from.

/** What each light needs: where it is, how strong it is (below zero on a bridge), how far it reaches, the way it faces (0, 0: down, like a street lamp), its colour. */
const EACH = 10, MOST = 1600;
/** Moving headlights: x, z, turn, strength: 1 for a car, less than 0 for a bicycle, which has one lamp that lights the road closer to it, and wide enough to be seen on both sides of the rider. Whoever moves them writes them here anew for each picture. */
export const beams: number[] = [];
/** How high the bridge is that the rider is on, NaN if there is none. Up there only headlights on the same road count. */
export const bridge = { y: NaN };

type Hue = [number, number, number];
/** Light of a town where street lamps are not orange, see Region: their colour, that of shops, and the circles with warm lamps, x, z, radius. */
export const street: { hue: Hue | null; shops: Hue; warm: Hue[] } = { hue: null, shops: [1, 1, 1], warm: [] };
export function lampsIn(region: Region, origin: Origin) { const l = region.lamps; street.hue = l?.hue ?? null; street.shops = l?.shops ?? street.shops; street.warm = (l?.warm ?? []).map(([a, b, r]) => [...toLocal(origin, a, b), r]); }
/** How warm the street lamps are at a place: 1 is orange, as in most towns. Those of highways stay warm everywhere: they belong to the state, not to the town. */
export const warmAt = (x: number, z: number, edge = 0) => (street.hue ? Math.max(0, ...street.warm.map(([a, b, r]) => clamp((r - Math.hypot(x - a, z - b)) / (edge || 1e-6), 0, 1))) : 1);
/** Street, wall and park lamps. Keep the pool and the gleam under the same glass. */
export const BULBS = [
  { size: 1, tall: 1, out: 2.1, up: 7.2, power: 160, reach: 27, gleam: 26 },
  { size: 1, tall: 1, out: 0.95, up: -0.45, power: 40, reach: 15, gleam: 13 },
  { size: 0.65, tall: 0.5 / 0.65, out: 2.1 * 0.65, up: 3.6, power: 22, reach: 11, gleam: 6 },
];
/** Those of highways, -1 and -2, look like those of streets. */
export const bulb = (kind: number) => BULBS[Math.max(0, kind)];
/** Whether a lamp shines in the colour of its town: all that stand on poles, but not those of highways. */
export const hued = (kind: number, x: number, z: number) => !!street.hue && (kind === 0 || kind === 2) && !warmAt(x, z);

/** The lights of one square of the map. */
export function lightsOf(d: TileData): Float32Array {
  const out: number[] = [], l = d.lamps, g = d.glows;
  for (let i = 0; i < l.length; i += 5) {
    const kind = l[i + 4], b = bulb(kind), x = l[i] + Math.sin(l[i + 3]) * b.out, z = l[i + 2] - Math.cos(l[i + 3]) * b.out;
    // A terrace can be higher than the upper slice. Keep the pool the same distance below the bulb even there.
    let y = l[i + 1];
    if (kind === 2) y = Math.min(y, gridHeight(d.heights, d.cells, (x - d.x) * d.cells / d.size, (z - d.z) * d.cells / d.size) + LAMP_AT[1]);
    out.push(x, y + b.up, z, kind < -1 && ALOFT ? -b.power : b.power, b.reach, 0, 0, ...(hued(kind, l[i], l[i + 2]) ? street.hue! : [1, 0.62, 0.3]));
  }
  for (const b of d.boards as Mark[]) if (b.look >= LOOK.pole) out.push(b.x + b.nx * POLE.out, b.y + POLE.up, b.z + b.nz * POLE.out, b.look === LOOK.aloft && ALOFT ? -400 : 400, 40, 0, 0, 1, 0.62, 0.3);
  // Bright, but not as far as the lamps out in the street, or both would mix there.
  if (g && street.hue) for (let i = 0; i < g.length; i += 5) out.push(g[i], g[i + 1], g[i + 2], 44, 11, g[i + 3], g[i + 4], ...street.shops);
  else if (g) for (let i = 0; i < g.length; i += 5) { const cool = (Math.abs(g[i] * 7.3 + g[i + 2] * 3.1) % 1) > 0.6; out.push(g[i], g[i + 1], g[i + 2], 17, 14, g[i + 3], g[i + 4], ...(cool ? [0.8, 0.92, 1] : [1, 0.74, 0.45])); }
  if (d.floods) for (const v of d.floods) out.push(v);
  return new Float32Array(out);
}

const spots = (fragmentShader: string, vertexShader: string, uniforms: Record<string, THREE.IUniform>, attributes: [string, number][], most: number, each: number) => {
  const g = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(most * each), each).setUsage(THREE.DynamicDrawUsage); let at = 0;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, n] of attributes) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(data, n, at)); at += n; }
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  return { scene, data, uniforms, geometry: g };
};
const none = new THREE.Camera();

export class Lamps {
  private still = spots(/* glsl */ `
    varying vec2 vAt; flat varying vec3 vLamp, vHue; flat varying vec4 vKind; uniform sampler2D tHigh; uniform vec4 uFrame; uniform float uUp, uBase, uWay, uAloft;
    void main(){
      // The road of a bridge lies 7.9 m below its lamps, that of a freeway, whose lamps reach farther, 12.9 m. What it crosses gets nothing from them.
      float up = vKind.y > 35. ? 12.9 : 7.9; vec3 L = vLamp - vec3(vAt.x, uAloft > .5 ? vLamp.y - up + .3 : texture2D(tHigh, (vAt - uFrame.xy) / uFrame.z).r + uBase + uUp, vAt.y); float r2 = dot(L, L), r = sqrt(r2), w = max(1. - pow(r / vKind.y, 4.), 0.);
      float aim = dot(vKind.zw, vKind.zw) > .1 ? .12 + .88 * max(dot(-L.xz, vKind.zw) / r, 0.) : smoothstep(-.25, .3, L.y / r), I = abs(vKind.x) * aim * w * w / (r2 + 1.);
      gl_FragColor = uWay > .5 ? vec4(L / r, 1.) * I : vec4(vHue * I, uAloft > .5 ? (vLamp.y - up - uBase) * I : 1.);
    }`, /* glsl */ `
    attribute vec3 aLamp, aHue; attribute vec4 aKind; varying vec2 vAt; flat varying vec3 vLamp, vHue; flat varying vec4 vKind; uniform vec4 uFrame; uniform float uAloft;
    void main(){ vAt = aLamp.xz + position.xy * aKind.y; vLamp = aLamp; vHue = aHue; vKind = aKind; gl_Position = (aKind.x < 0.) == (uAloft > .5) ? vec4((vAt - uFrame.xy) / uFrame.z * 2. - 1., 0., 1.) : vec4(2., 2., 2., 1.); }`,
  { tHigh: { value: null }, uFrame: { value: new THREE.Vector4() }, uUp: { value: 0 }, uBase: { value: 0 }, uWay: { value: 0 }, uAloft: { value: 0 } }, [['aLamp', 3], ['aKind', 4], ['aHue', 3]], MOST, EACH);
  /** Two beams that lie on the road ahead, bright near the car and wider and weaker farther on. */
  private moving = spots(/* glsl */ `
    varying vec2 vOn; flat varying vec3 vWay; uniform float uWay;
    void main(){
      bool one = vWay.z < 0.; float far_ = vOn.y, a = one ? abs(vOn.x) / (.8 + far_ * .32) : (abs(vOn.x) - .55) / (.55 + far_ * .2);
      float I = far_ < 0. ? 0. : 8. * exp(-a * a * 1.6) * smoothstep(.4, one ? 2.6 : 3.5, far_) / (1. + far_ * far_ * (one ? .008 : .012)) * (1. - smoothstep(20., 38., far_)) * abs(vWay.z);
      gl_FragColor = uWay > .5 ? vec4(vWay.x, .42, vWay.y, 1.) * I : vec4(vec3(1., .95, .86) * I, 1.);
    }`, /* glsl */ `
    attribute vec4 aBeam; varying vec2 vOn; flat varying vec3 vWay; uniform vec4 uFrame;
    void main(){ vec2 go = vec2(sin(aBeam.z), -cos(aBeam.z)); vOn = vec2(position.x * 9., position.y * 20. + 18.); vWay = vec3(-go, aBeam.w); vec2 p = aBeam.xy + go * (vOn.y + 1.9) + vec2(-go.y, go.x) * vOn.x; gl_Position = vec4((p - uFrame.xy) / uFrame.z * 2. - 1., 0., 1.); }`,
  { uFrame: { value: new THREE.Vector4() }, uWay: { value: 0 } }, [['aBeam', 4]], 80, 4);
  private wipe = pass({}, 'void main(){ gl_FragColor = vec4(0.); }');

  constructor(private renderer: THREE.WebGLRenderer) {
    // Made ready by day, so that nothing has to be made when night falls.
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(kept.lamps);
    for (const s of [this.still, this.moving]) void renderer.compileAsync(s.scene, none);
    renderer.setRenderTarget(was); void warm(renderer, [[this.wipe, kept.lamps]]);
  }
  private fill(s: ReturnType<typeof spots>, x: number, y: number, w: number, h: number) {
    const r = this.renderer, to = kept.lamps, was = r.autoClear;
    to.viewport.set(x, y, w, h); r.autoClear = false; r.setRenderTarget(to); this.wipe.render(r); r.render(s.scene, none); r.autoClear = was;
  }

  /** All lamps and windows around, for the same square of the ground as the light grid. high: the heights of the ground there, above base. */
  lay(all: Iterable<Float32Array>, x: number, z: number, size: number, base: number, high: THREE.Texture) {
    const { data, uniforms: u, geometry } = this.still, a = data.array as Float32Array, near: [number, Float32Array, number][] = [];
    for (const l of all) for (let i = 0; i < l.length; i += EACH) { const R = l[i + 4]; if (l[i] > x - R && l[i] < x + size + R && l[i + 2] > z - R && l[i + 2] < z + size + R) near.push([Math.hypot(l[i] - x - size / 2, l[i + 2] - z - size / 2), l, i]); }
    if (near.length > MOST) near.sort((p, q) => p[0] - q[0]).length = MOST;
    near.forEach(([, l, i], k) => { for (let j = 0; j < EACH; j++) a[k * EACH + j] = l[i + j]; });
    data.needsUpdate = true; geometry.instanceCount = near.length;
    u.tHigh.value = high; u.uFrame.value.set(x, z, size, 0); u.uBase.value = base;
    for (const [k, up] of LAMP_AT.entries()) for (const way of [0, 1]) { u.uUp.value = up; u.uWay.value = way; this.fill(this.still, k * POINTS, way * POINTS, POINTS, POINTS); }
    const some = near.some(([, l, i]) => l[i + 3] < 0); lit.all[LIT.hue * 4 + 3] = some ? 1 : 0; if (!some) return;
    u.uAloft.value = 1; for (const way of [0, 1]) { u.uWay.value = way; this.fill(this.still, POINTS + way * BEAMS, POINTS * 2, BEAMS, BEAMS); } u.uAloft.value = 0;
  }
  /** Headlights, once for each picture. */
  move(px: number, pz: number) {
    const { data, uniforms: u, geometry } = this.moving, half = (BEAMS * BEAM) / 2, x = Math.round((px - half) / BEAM) * BEAM, z = Math.round((pz - half) / BEAM) * BEAM, a = data.array as Float32Array, n = Math.min(80, beams.length / 4);
    for (let i = 0; i < n * 4; i++) a[i] = beams[i];
    data.needsUpdate = true; geometry.instanceCount = n; u.uFrame.value.set(x, z, half * 2, 0);
    for (const way of [0, 1]) { u.uWay.value = way; this.fill(this.moving, way * BEAMS, POINTS * 2, BEAMS, BEAMS); }
    this.renderer.setRenderTarget(null); lit.set(LIT.beams, x, z, 1 / (half * 2), 1); lit.all[LIT.flat * 4 + 3] = Number.isNaN(bridge.y) ? 1e5 : bridge.y;
  }
}
