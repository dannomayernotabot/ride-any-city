import * as THREE from 'three';
import type { Light, Sky } from '../sky';
import { Pair, Pass, SIFT, SOUND, WHERE } from './kit';
import { LIT, type Sunlit } from './touch';

// The air. It gets thinner with height and lies thickest over water and in hollows. It hides what is far away behind the colour
// of the sky in that direction, and it lights up where the sun shines into it, which the shadow maps know: that makes the shafts.

/** How much air there is up to a distance t along a ray that climbs by dy with each metre. uAir: two layers, each with its density and one over its height. */
const AIR = /* glsl */ `
uniform vec4 uAir; uniform float uUp; // height of the eye above the lowest ground around
float haze(float t, float dy) {
  vec2 k = dy * t * uAir.yw, flat_ = step(abs(k), vec2(1e-3)), g = mix((1. - exp(min(-k, 60.))) / (k + flat_), 1. - k * .5, flat_); // no more than 60: straight down where no ground is yet it would grow endless, and mixing that gives a broken number
  // Far out the air is clearer than over a city, or no mountain would ever be seen.
  return dot(uAir.xz, exp(-uUp * uAir.yw) * g) * (t < 4000. ? t : 4000. + (t - 4000.) * .12);
}`;

const STEPS = 14;

export class Air {
  /** Sunlit haze up to where the shadow maps end, and the distance that it was measured for. */ readonly shafts: Pair;
  /** The sky all around as a small picture: from left to right the compass, upwards from the horizon to overhead. */ readonly sky: THREE.WebGLRenderTarget;
  /** What a shader needs that puts the air in, see COVER. */ readonly on: Record<string, THREE.IUniform>;
  private march: Pass; private unroll: Pass; private cube: THREE.WebGLCubeRenderTarget; private eye: THREE.CubeCamera; private stage = new THREE.Scene();
  private age = 1e9; private lit: Light | null = null;

  constructor(private common: Record<string, THREE.IUniform>, private sun: Sunlit) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.shafts = new Pair({ ...half, format: THREE.RGFormat });
    this.sky = new THREE.WebGLRenderTarget(64, 24, { ...half, wrapS: THREE.RepeatWrapping });
    this.cube = new THREE.WebGLCubeRenderTarget(32, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.eye = new THREE.CubeCamera(0.1, 2000, this.cube);
    this.on = {
      uAir: { value: new THREE.Vector4() }, uUp: { value: 0 }, uReach: { value: 100 }, uOpen: { value: 0.6 }, tAround: { value: this.sky.texture }, tShafts: { value: null },
      uSunAt: { value: new THREE.Vector3() }, uSunLight: { value: new THREE.Color() },
    };
    // The sky is drawn small into a cube and spread out softly. The sun itself is left out: the haze has its own way to glow around it.
    this.unroll = new Pass({ tCube: { value: this.cube.texture } }, /* glsl */ `
      varying vec2 vUv; uniform samplerCube tCube; ${SOUND}
      void main() {
        float a = (vUv.x - .5) * 6.283185, up = vUv.y * vUv.y, all = 0.; vec3 sum = vec3(0.);
        for (int j = 0; j < 3; j++) for (int i = -2; i <= 2; i++) {
          float b = a + float(i) * .16, y = clamp(up + .02 + float(j) * .06, 0., 1.), r = sqrt(1. - y * y), w = exp(-float(i * i) * .3 - float(j) * .5);
          vec3 c = min(textureLod(tCube, vec3(sin(b) * r, y, -cos(b) * r), 1.5).rgb, 3.); if (sound(c)) { sum += c * w; all += w; }
        }
        gl_FragColor = vec4(sum / max(all, 1e-4), 1.);
      }`);
    this.march = this.ray();
  }

  private ray() {
    const on: Record<string, THREE.IUniform> = { ...this.common, ...this.on, ...this.sun.on, tOld: { value: null }, uEye: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uFresh: { value: 1 }, uSteps: { value: STEPS } };
    return new Pass(on, /* glsl */ `
      varying vec2 vUv; uniform highp sampler2D tOld; uniform mat4 uTurn, uPast; uniform vec3 uEye; uniform vec2 uSize; uniform float uReach, uFrame, uFresh, uOpen, uSteps;
      ${WHERE} ${SOUND} ${AIR} ${SIFT} ${LIT}
      void main() {
        ivec2 at = min(ivec2(gl_FragCoord.xy) * 4 + 2, ivec2(uSize) - 1); float d = texelFetch(tDepth, at, 0).x; vec2 uv = (vec2(at) + .5) / uSize;
        vec3 v = place(uv, d); float t = length(v), end = min(t, uReach), sum = 0., noise = sift(gl_FragCoord.xy, uFrame); vec3 dir = mat3(uTurn) * (v / t);
        for (int i = 0; i < ${STEPS}; i++) { if (float(i) >= uSteps) break; // closer steps near the eye
          float x = (float(i) + noise) / uSteps, s = end * x * sqrt(x), wide = end * 1.5 * sqrt(x) / uSteps;
          sum += dot(uAir.xz, exp(-(uUp + dir.y * s) * uAir.yw)) * exp(-haze(s, dir.y)) * lit(uEye + dir * s) * wide;
        }
        // Goes on from the last frame where that saw the same thing.
        vec4 c = uPast * vec4(v, 1.); vec2 then_ = c.xy / c.w * .5 + .5, old = textureLod(tOld, then_, 0.).xy;
        float same = uFresh > .5 || any(lessThan(then_, vec2(0.))) || any(greaterThan(then_, vec2(1.))) ? 0. : 1. - smoothstep(.06, .2, abs(min(old.y, 2000.) / min(t, 2000.) - 1.));
        float all = sound(old.x + old.y) ? mix(sum, old.x, same * .9) : sum;
        gl_FragColor = vec4(sound(all) ? min(all, 1e3) : 0., sound(t) ? min(t, 30000.) : 30000., 0., 1.);
      }`);
  }

  /** Before the picture is drawn: how clear the day is, and what the sky looks like, whose clouds drift. low: the lowest ground around. */
  ready(r: THREE.WebGLRenderer, sky: Sky, low: number, eye: THREE.Vector3, dt: number) {
    const l = sky.light, u = this.on;
    if ((this.age += dt) > 6 || this.lit !== l || !r.properties.has(this.sky)) {
      this.age = 0; this.lit = l;
      const dome = sky.dome.clone();
      dome.position.set(0, 0, 0);
      this.stage.clear(); this.stage.add(dome);
      const { uDisc } = (sky.dome.material as THREE.ShaderMaterial).uniforms, disc = uDisc.value;
      uDisc.value = 0; this.eye.update(r, this.stage); uDisc.value = disc;
      this.unroll.run(r, this.sky);
    }
    // l.air says how clear the day is. Near the ground of a city the haze is much thicker than that.
    const thin = 0.04 * l.air ** 0.56;
    (u.uAir.value as THREE.Vector4).set(thin, 1 / 900, thin * 3 * (1 + l.wet * 0.4), 1 / 42);
    u.uUp.value = Math.max(-500, eye.y - low) || 0; // right after a journey low can still be that of another place, kilometres higher, and air that thick is more than a number can hold
    (u.uSunAt.value as THREE.Vector3).copy(sky.towards);
    (u.uSunLight.value as THREE.Color).copy(sky.sun.color).multiplyScalar(sky.sun.intensity);
  }

  draw(r: THREE.WebGLRenderer, eye: THREE.Vector3, size: THREE.Vector2, fresh: boolean, poor: boolean) {
    this.on.uReach.value = Math.min(this.sun.reach, 320);
    this.shafts.turn();
    const on = this.march.on;
    on.tOld.value = this.shafts.was.texture; on.uFresh.value = fresh ? 1 : 0; on.uSteps.value = poor ? 7 : STEPS; on.uEye.value.copy(eye); on.uSize.value.copy(size);
    this.march.run(r, this.shafts.now);
    this.on.tShafts.value = this.shafts.now.texture;
  }
}

/** Puts the air in front of a colour. v: where the point lies as seen from the camera, d: its depth. */
export const COVER = /* glsl */ `
uniform highp sampler2D tShafts; uniform sampler2D tAround; uniform mat4 uTurn; uniform vec3 uSunAt, uSunLight; uniform float uReach, uOpen;
${AIR}
vec3 cover(vec3 c, vec3 v, float d, vec2 uv) {
  float t = length(v), near_ = 0., all = 0.; vec3 dir = mat3(uTurn) * (v / t); float mu = dot(dir, uSunAt);
  // The shafts were measured for one point in sixteen: take the neighbours that lie as far away as this one.
  vec2 size = vec2(textureSize(tShafts, 0)), p = uv * size - .5, f = fract(p); ivec2 i = ivec2(floor(p)), top = ivec2(size) - 1;
  for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1); vec2 s = texelFetch(tShafts, clamp(i + o, ivec2(0), top), 0).xy, g = mix(1. - f, f, vec2(o)); float w = (g.x * g.y + .01) / (.02 + abs(min(s.y, 1500.) / min(t, 1500.) - 1.)); near_ += s.x * w; all += w; }
  near_ /= all;
  // The picture of the sky has its own air in it already. Only at the horizon does it get as much as the land that ends there.
  float far_ = d >= 1. ? mix(7000., 900., smoothstep(.0, .14, dir.y)) : t, tau = haze(far_, dir.y), edge = haze(min(t, uReach), dir.y);
  // Looking into the sun the bright air beyond the last shadow can wash out a whole skyline.
  // Roll off that extra haze, keeping the shafts nearby and the colour of the horizon.
  float beyond = max(tau - edge, 0.), glare = smoothstep(.74, .83, mu) * (1. - smoothstep(4000., 11000., t));
  if (d < 1. && uSunLight.r > 1.) {
    tau = mix(tau, edge + beyond / (1. + 6. * beyond), glare);
    // Beyond the streets let the strong forward glow of the shafts fall back to the ambient haze.
    near_ *= 1. - mix(.55, .75, smoothstep(1., 2., beyond)) * glare * smoothstep(900., 2800., t);
  }
  // Blue light is scattered more than red: what is far away turns blue, and what shines through the haze turns warm.
  vec3 through = exp(-tau * vec3(.86, 1., 1.2));
  // The sun makes the air glow, most of all close around itself.
  float glow = .025 / pow(max(1.5625 - 1.5 * mu, 1e-3), 1.5) + .0167 * (1. + mu * mu);
  vec3 sky = texture2D(tAround, vec2(atan(dir.x, -dir.z) * .159155 + .5, sqrt(clamp(max(dir.y, 0.) + .05, 0., 1.)))).rgb;
  float open_ = mix(.5, 1., smoothstep(30., 900., far_)); // between houses and trees the air sees little of the sky
  return c * through + sky * (1. - through) * open_ + uSunLight * glow * (near_ * 1.5 + uOpen * max(exp(-edge) - exp(-tau), 0.));
}`;
