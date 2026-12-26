import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { hash } from '../shared/geo';
import { Pass, steps, WHERE } from './film/kit';
import { LIT } from './light';
import { Many } from './many';
import { current } from './current';
import { patch, world } from './materials';

// Water is hardly ever seen itself. What one sees is the sky, the shore and the sun in thousands of small mirrors, the waves, and only where one
// looks down steeply some of the colour below. So there are three things here: the waves, what they mirror, and how much of each comes through.

/** Four sheets of waves, each repeated after so many metres: from the swell of a ferry down to the ripples of a breeze. */
const TILES = [157, 37, 8.3, 1.9], EACH = 26, N = 256;
/** The mean square of the slope that each sheet adds, in a light breeze. */
const SLOPE = [0.0011, 0.0034, 0.0048, 0.0042];
/** Out of which direction the wind comes: southwest, over the Sound. */
const WIND = (225 * Math.PI) / 180;

/**
 * The waves of this moment, as slopes, drawn anew every frame into two small textures. Long waves run faster than short ones, just as real ones do.
 * The graphics card makes smaller copies of them, in which the slopes cancel out with distance. What is lost that way comes back as roughness.
 */
class Waves {
  private to = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8 });
  private wave: THREE.Vector4[] = []; private speed: number[] = []; private quad: FullScreenQuad;
  constructor() {
    TILES.forEach((size, s) => {
      const all: [number, number, number][] = [];
      let sum = 0;
      for (let i = 0; i < EACH; i++) {
        // Longer waves keep to the wind, short ones run everywhere.
        const r = 2.2 + 13 * ((i + hash(i, s, 1)) / EACH) ** 1.15, a = (hash(i, s, 2) + hash(i, s, 3) - 1) * (0.9 + s * 0.5) + (hash(i, s, 5) < 0.12 ? Math.PI : 0), x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), k = Math.hypot(x, z) || 1, slope = k ** -0.35;
        all.push([x || (z ? 0 : 1), z, slope]);
        sum += slope * slope / 2;
      }
      for (const [i, [x, z, slope]] of all.entries()) {
        const k = (2 * Math.PI * Math.hypot(x, z)) / size;
        this.wave.push(new THREE.Vector4(x, z, slope * Math.sqrt(SLOPE[s] / sum), hash(i, s, 4) * 6.283));
        // Gravity drives them, and the skin of the water the smallest.
        this.speed.push(Math.sqrt(9.81 * k + 7.4e-5 * k ** 3));
      }
    });
    for (const t of this.to.textures) t.generateMipmaps = true;
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uWave: { value: this.wave.map((w) => w.clone()) } },
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; in vec2 vUv; uniform vec4 uWave[${EACH * 4}];
        vec2 sheet(int s) { vec2 o = vec2(0.); for (int i = s * ${EACH}; i < (s + 1) * ${EACH}; i++) { vec4 w = uWave[i]; o += normalize(w.xy) * w.z * cos(6.2831853 * dot(w.xy, vUv) + w.w); } return o; }
        void main(){ a = vec4(sheet(0), sheet(1)); b = vec4(sheet(2), sheet(3)); }`,
    }));
    steps.add(this.quad);
    water.uWaveA.value = this.to.textures[0]; water.uWaveB.value = this.to.textures[1];
  }
  draw(r: THREE.WebGLRenderer, time: number) {
    const now = (this.quad.material as THREE.ShaderMaterial).uniforms.uWave.value as THREE.Vector4[];
    for (let i = 0; i < now.length; i++) now[i].w = this.wave[i].w - ((this.speed[i] * time) % 6.2831853);
    r.setRenderTarget(this.to); this.quad.render(r);
  }
}

/**
 * The picture before this one, small, with the distance of every point: a mirror for the water. Whatever is worth being mirrored in it, the far shore,
 * the towers, ships and trees, stands in the picture just above it. So it costs next to nothing, and everything finds its own reflection, with the air in front of it.
 */
class Past {
  private to = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter }); private pass: Pass;
  constructor(lens: Record<string, THREE.IUniform>) {
    this.pass = new Pass({ tPic: { value: null }, tDepth: lens.tDepth, uLens: lens.uLens, uLensFar: lens.uLensFar }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic; ${WHERE}
      void main(){ float d = texture2D(tDepth, vUv).x; gl_FragColor = vec4(min(texture2D(tPic, vUv).rgb, vec3(6.)), d > .999999 ? 60000. : min(60000., away(d))); }`);
  }
  keep(r: THREE.WebGLRenderer, pic: THREE.Texture, camera: THREE.PerspectiveCamera) {
    const from = pic.image as { width: number; height: number }, w = Math.max(2, from.width >> 1), h = Math.max(2, from.height >> 1);
    if (this.to.width !== w || this.to.height !== h) this.to.setSize(w, h);
    this.pass.on.tPic.value = pic; this.pass.run(r, this.to);
    water.uMirror.value = this.to.texture;
    water.uMirrorM.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
}

/** Shared by all water, near and far. */
export const water = {
  uWaveA: { value: null as THREE.Texture | null }, uWaveB: { value: null as THREE.Texture | null }, uMirror: { value: null as THREE.Texture | null }, uMirrorM: { value: new THREE.Matrix4() },
  /** How many steps to look for things close by that are mirrored: fewer on weak computers. */ uSteps: { value: 14 },
};
/** wanted: for how many more pictures the waves move and the last picture is kept. Streets without water in sight do not pay for either; the far sea is content with waves that stand still. */
const waves = new Waves();
let past: Past, wanted = 2;
export function prepareMirror(lens: Record<string, THREE.IUniform>) { past = new Past(lens); }
/** Before anything is drawn. */
export function stir(r: THREE.WebGLRenderer) { if (wanted > 0) waves.draw(r, world.time.value); }
/** After the air is in the picture. */
export function mirror(r: THREE.WebGLRenderer, pic: THREE.Texture, camera: THREE.PerspectiveCamera) { if (wanted-- > 0) past.keep(r, pic, camera); }

/** For any material with an environment, once the environment is declared. Everything here is in the axes of the world. */
export const WATER = /* glsl */ `
uniform sampler2D uWaveA, uWaveB, uMirror; uniform mat4 uMirrorM; uniform int uSteps;
const vec2 WIND = vec2(${(-Math.sin(WIND)).toFixed(4)}, ${Math.cos(WIND).toFixed(4)});
/** The slope of the surface at a point, and how much slope there is in waves too small to be seen from here. rest: 1 in a breeze, less where it is sheltered. */
vec3 wavesAt(vec2 p, float rest) {
  vec2 q = vec2(dot(p, WIND), dot(p, vec2(-WIND.y, WIND.x))), dx = dFdx(p), dy = dFdy(p); float a = dot(dx, dx), b = dot(dy, dy), px = pow(max(a * b, 1e-12), .25);
  // Gusts pass over the water, and between them lie long calm streaks.
  float gust = vnoise(q / vec2(210., 120.) - vec2(uTime * .02, 0.)) * .65 + vnoise(q / vec2(47., 31.) - vec2(uTime * .06, 0.)) * .35, bend = vnoise(q / 260.) * 60.;
  float slick = smoothstep(.56, .72, vnoise(vec2(q.x / 620., (q.y + bend) / 34.)) * .7 + vnoise(vec2(q.x / 190. + 9., (q.y + bend) / 13.)) * .3), wind = rest * mix(.45, 1.35, gust);
  vec4 k = vec4(rest, wind, wind * (1. - .7 * slick), wind * (1. - .88 * slick));
  // From a low angle a pixel is long and narrow. Waves that are only a little longer than it are left out, or they would sparkle as hard dashes.
  vec4 lod = log2(max(px, 1e-4) * vec4(${TILES.map((t) => ((N * 1.5) / t).toFixed(3)).join(', ')}));
  vec2 s = textureLod(uWaveA, q / ${TILES[0].toFixed(1)}, lod.x).xy * k.x + textureLod(uWaveA, q / ${TILES[1].toFixed(1)} + .37, lod.y).zw * k.y + textureLod(uWaveB, q / ${TILES[2].toFixed(1)}, lod.z).xy * k.z + textureLod(uWaveB, q / ${TILES[3].toFixed(1)} + .61, lod.w).zw * k.w;
  vec4 seen = exp(-pow(px * vec4(${TILES.map((t) => (13 / t).toFixed(4)).join(', ')}) * 1.1, vec4(2.)));
  return vec3(WIND * s.x + vec2(-WIND.y, WIND.x) * s.y, dot(vec4(${SLOPE.join(', ')}) * k * k, 1. - seen));
}
vec3 skyFrom(vec3 r, float rough) {
  #ifdef ENVMAP_TYPE_PMREM
    return textureLod(envMap, envMapRotation * r, roughnessToMip(rough)).rgb;
  #else
    return fogColor;
  #endif
}
/** The distance of whatever stands at a point of the last picture. Never blended: between a tree and the water behind it there is nothing. */
float pastAt(vec2 u) { ivec2 s = textureSize(uMirror, 0); return texelFetch(uMirror, min(ivec2(u * vec2(s)), s - 1), 0).a; }
/** What comes to a point of the water out of a direction. sg: how much the small waves spread it, which draws every reflection out up and down. */
vec3 mirrorAt(vec3 at, vec3 r, float sg, float away_) {
  vec3 c = skyFrom(r, clamp(sg * 1.5, .06, .4)), sum = vec3(0.); float all = 0.;
  if (uSteps == 0) return c;
  // Things close by: go along the ray until it passes behind something in the picture.
  float t = max(.6, away_ * .025), step_ = 1.55, hit = 0.; vec3 found = vec3(0.);
  // Farther out the picture is too coarse for that, and there the next step finds the same things.
  float close_ = 1. - smoothstep(140., 260., away_);
  if (close_ > 0.) for (int i = 0; i < 16; i++) {
    if (i >= uSteps) break;
    vec4 q = uMirrorM * vec4(at + r * t, 1.); vec2 u = q.xy / q.w * .5 + .5; if (q.w < .1 || u.x < 0. || u.x > 1. || u.y > 1.) break;
    float o = pastAt(u), behind = q.w - o;
    // Whatever stands no higher than the water is the water itself, just behind the wave.
    float tall = cameraPosition.y + (at.y + r.y * t - cameraPosition.y) * o / q.w - at.y;
    if (behind > 0. && behind < t * .6 + 1.5 && o > 2.5 && tall > .15 + o * .01) { found = textureLod(uMirror, u, 0.).rgb; hit = close_ * smoothstep(0., .06, min(min(u.x, 1. - u.x), 1. - u.y)); break; }
    t *= step_;
  }
  // Things far away: they stand in the picture where the ray points to.
  if (hit < 1.) for (int i = 0; i < 4; i++) {
    vec3 d = r + vec3(0., sg * (float(i) * .8 - .7), 0.); d.y = max(d.y, .004 + .004 * float(i)); vec4 q = uMirrorM * vec4(normalize(d), 0.); if (q.w <= 0.) continue;
    vec2 u = q.xy / q.w * .5 + .5; float ok = smoothstep(0., .08, min(u.x, 1. - u.x)) * smoothstep(0., .05, 1. - u.y) * step(0., u.y); if (ok <= 0.) continue;
    ok *= step(max(away_ * 1.02, 2.5), pastAt(u)); sum += min(textureLod(uMirror, u, 0.).rgb, vec3(2.2)) * ok; all += ok;
  }
  c = mix(c, sum / max(all, .001), all / 4.);
  return mix(c, found, hit);
}
/**
 * The light that comes from water. at: the point; v: the way to the eye; s: its slope and the slopes too small to see; under: light out of the water itself;
 * l and sun: the way to the sun and its light.
 */
vec3 waterLight(vec3 at, vec3 v, float away_, vec3 s, vec3 under, vec3 l, vec3 sun) {
  // From low down the backs of the waves are hidden, and what is seen leans towards the eye. So distant water mirrors the sky some way up, and is darker than the horizon.
  float sg = sqrt(s.z + 2e-4), low = max(v.y, 0.), lean = sg * 1.05 * exp(-low / (sg * 2.2 + .01)); vec2 way = v.xz / max(length(v.xz), 1e-3);
  vec3 n = normalize(vec3(-s.x + way.x * lean, 1., -s.y + way.y * lean)); float nv = dot(n, v), bent = .5 * (nv + sqrt(nv * nv + .0016)); n = normalize(n + v * (bent - nv)); nv = bent; // never quite from behind
  float shine = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 r = reflect(-v, n); r = normalize(vec3(r.x, sqrt(r.y * r.y + 4e-4), r.z));
  vec3 c = mix(under, mirrorAt(at, r, sg, away_), shine);
  // The sun, once in each wave that has the right slope: close by single flashes, far away a broad road of light.
  vec3 h = normalize(l + v); float var = s.z + .0009; vec2 off = h.xz / max(h.y, .05) + s.xy; float p = exp(-dot(off, off) / (2. * var)) / (6.2832 * var), f = .02 + .98 * pow(1. - max(dot(v, h), 0.), 5.);
  c += sun * min(p * f / (4. * pow(max(h.y, .2), 4.) * max(low + sg * .6, .04)), 26.) * smoothstep(-.02, .03, l.y);
  return c;
}`;

/** The sheet of water in the streets' own scene. grid: metres along the shore and out from it, in the strip where it washes up; everywhere else the second is large. The colour's fourth byte says how sheltered the water is, from 0 for the sea to 4 for a basin. */
export function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -14 });
  m.onBeforeRender = () => { wanted = 3; };
  return patch(m, 'water', [
    'attribute vec4 tint; attribute vec2 grid; varying vec4 vTint; varying vec2 vGrid; varying vec3 vAt;', 'vTint = tint; vGrid = grid; vAt = (modelMatrix * vec4(position, 1.)).xyz;',
  ], ['varying vec4 vTint; varying vec2 vGrid; varying vec3 vAt;', 'float sRough = 1., sMetal = 0.; vec3 sGlow = vec3(0.); diffuseColor.rgb = pow(vTint.rgb, vec3(2.2)) * .55;', ''],
  (s) => s.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${WATER}\n${current}`).replace('#include <opaque_fragment>', /* glsl */ `
    { float away_ = length(vViewPosition); vec3 v = normalize(cameraPosition - vAt), s = wavesAt(vAt.xz, mix(1., .12, min(1., vTint.a * 255. / 64.)));
      // A stream between walls lies in the light of the town, not in that of the open water.
      bool running = vTint.a * 255. > 72.;
      vec3 under = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * (running ? vec3(1.) : uLxAll[${LIT.apart}].rgb), white = under / max(diffuseColor.rgb, vec3(1e-3)), l = vec3(0., 1., 0.), sun = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        l = transformDirectionByInverseViewMatrix(directionalLights[0].direction, viewMatrix); sun = directionalLights[0].color;
        // No glitter in the shade of a house: how much of the sun reached the water says so.
        sun *= clamp(reflectedLight.directDiffuse.g * PI / max(diffuseColor.g * sun.g * max(l.y, .03), 1e-5), 0., 1.);
      #endif
      if (uWet > .4 && away_ < 40.) { // rings where drops fall
        for (int k = 0; k < 2; k++) { vec2 p = vAt.xz * (1.7 + float(k) * 1.1) + float(k) * 7.3, i = floor(p); float o = h21(i + float(k)), t = fract(uTime * .9 + o * 9.); vec2 d = fract(p) - .5 - (vec2(h21(i + 3.), h21(i + 5.)) - .5) * .5; float e = length(d) - t * .42;
          s.xy += d / (length(d) + .02) * sin(e * 60.) * exp(-e * e * 700.) * (1. - t) * .3 * uWet * (1. - smoothstep(12., 40., away_)); }
      }
      if (running) stream(vAt.xz, normalize(vGrid), abs(vTint.a * 255. - 88.) / 8., vTint.r, away_, white, s, under);
      outgoingLight = waterLight(vAt, v, away_, s, under, l, sun);
      if (!running && vGrid.y < 50.) { // where it runs up against the shore and drains off again
        float d = vGrid.y, turn = uTime * .55 + vnoise(vec2(vGrid.x * .06, 3.)) * 9., reach = .5 + .75 * (.5 + .5 * sin(turn)) + .8 * vnoise(vec2(vGrid.x * .35, uTime * .12)), lace = vnoise(vAt.xz * 3.1 + s.xy * 4.) * .6 + vnoise(vAt.xz * 9.7 - uTime * .1) * .4;
        float foam = (1. - smoothstep(reach - .3, reach + .25, d)) * smoothstep(.36, .66, lace + .3 * (1. - smoothstep(0., .5, d))) + .55 * smoothstep(.62, .8, lace) * (1. - smoothstep(reach, reach * 2.8, d));
        outgoingLight = mix(outgoingLight, white * .62, clamp(foam, 0., .9) * (1. - smoothstep(45., 160., away_)));
      } }
    #include <opaque_fragment>`), water);
}

/** What a boat leaves behind it: a lane of churned water, and the two arms of its bow wave. A flat strip each, its length and width come from the boat. */
export function wakes(most: number) {
  const m = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -60 }), 'wake', [
    'attribute vec3 go; varying vec3 vBoat; varying vec2 vLane; varying vec2 vSea;', /* glsl */ `
    float s = (position.z + .5) * (go.x + go.z * 16.); vLane = vec2(position.x * 2. * (go.y * .5 + s * .4), s); vBoat = go; transformed = vec3(vLane.x, .06, s - go.x * .5); vSea = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xz;`,
  ], ['varying vec3 vBoat; varying vec2 vLane; varying vec2 vSea;', /* glsl */ `
    float sRough = .9, sMetal = 0.; vec3 sGlow = vec3(0.); diffuseColor.rgb = vec3(.58, .62, .62);
    float s = vLane.y, x = abs(vLane.x), v = vBoat.z, end = vBoat.x + v * 16., behind = max(0., s - vBoat.x), fine = 1. - smoothstep(300., 1500., length(vViewPosition)), lace = mix(.55, vnoise(vSea * 1.3) * .6 + vnoise(vSea * 4.1) * .4, fine);
    float lane = (1. - smoothstep(vBoat.y * .2, vBoat.y * .45 + behind * .016, x)) * exp(-behind / (v * 4.5)) * smoothstep(.25, .7, lace + .35 * exp(-behind / (v * 2.)));
    float arm = vBoat.y * .3 + s * .33, crest = exp(-pow(abs((x - arm) / (.5 + s * .02)), 2.)) * (.6 + .4 * sin(s * 6.283 / (1.2 + v * .5) - x * 1.4)) * exp(-s / (end * .22)) * smoothstep(.2, .7, lace + .15);
    diffuseColor.a = clamp(lane * .8 + crest * .75, 0., .9) * smoothstep(0., 2., s) * (1. - smoothstep(.7, 1., s / end)) * smoothstep(1.5, 5., v);`, '']);
  const all = new Many(new THREE.PlaneGeometry(1, 1, 1, 12).rotateX(-Math.PI / 2), m, most, false, false, 'go');
  return { mesh: all.mesh, clear() { all.n = 0; }, add(x: number, y: number, z: number, yaw: number, long: number, wide: number, v: number) { if (!all.full) all.own!.setXYZ(all.add(x, y, z, yaw), long, wide, v); }, done() { all.done(); } };
}
