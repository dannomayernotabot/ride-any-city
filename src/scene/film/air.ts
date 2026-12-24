import * as THREE from 'three';
import type { Light, Sky } from '../sky';
import { Pair, Pass, SIFT, WHERE } from './kit';

// The air. It gets thinner with height and lies thickest over water and in hollows. It hides what is far away behind the colour
// of the sky in that direction, and it lights up where the sun shines into it, which the shadow maps know: that makes the shafts.

/** How much air there is up to a distance t along a ray that climbs by dy with each metre. uAir: two layers, each with its density and one over its height. */
const AIR = /* glsl */ `
uniform vec4 uAir; uniform float uUp; // height of the eye above the lowest ground around
float haze(float t, float dy) {
  vec2 k = dy * t * uAir.yw, flat_ = step(abs(k), vec2(1e-3)), g = mix((1. - exp(-k)) / (k + flat_), 1. - k * .5, flat_);
  // Far out the air is clearer than over a city, or no mountain would ever be seen.
  return dot(uAir.xz, exp(-uUp * uAir.yw) * g) * (t < 4000. ? t : 4000. + (t - 4000.) * .12);
}`;

const MAPS = 3, STEPS = 14;

export class Air {
  /** Sunlit haze up to where the shadow maps end, and the distance that it was measured for. */ readonly shafts: Pair;
  /** The sky all around as a small picture: from left to right the compass, upwards from the horizon to overhead. */ readonly sky: THREE.WebGLRenderTarget;
  /** What a shader needs that puts the air in, see COVER. */ readonly on: Record<string, THREE.IUniform>;
  private march: Pass; private unroll: Pass; private cube: THREE.WebGLCubeRenderTarget; private eye: THREE.CubeCamera; private stage = new THREE.Scene();
  private age = 1e9; private lit: Light | null = null; private kinds = `${MAPS}true`;
  private shade = Array.from({ length: MAPS }, () => ({ map: { value: null as THREE.Texture | null }, to: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4() } }));

  constructor(private common: Record<string, THREE.IUniform>) {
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
      varying vec2 vUv; uniform samplerCube tCube;
      void main() {
        float a = (vUv.x - .5) * 6.283185, up = vUv.y * vUv.y, all = 0.; vec3 sum = vec3(0.);
        for (int j = 0; j < 3; j++) for (int i = -2; i <= 2; i++) {
          float b = a + float(i) * .16, y = clamp(up + .02 + float(j) * .06, 0., 1.), r = sqrt(1. - y * y), w = exp(-float(i * i) * .3 - float(j) * .5);
          sum += min(textureLod(tCube, vec3(sin(b) * r, y, -cos(b) * r), 1.5).rgb, 3.) * w; all += w;
        }
        gl_FragColor = vec4(sum / all, 1.);
      }`);
    this.march = this.ray(MAPS, true);
  }

  private ray(maps: number, compare: boolean) {
    const on: Record<string, THREE.IUniform> = { ...this.common, ...this.on, tOld: { value: null }, uEye: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uFresh: { value: 1 }, uSteps: { value: STEPS } };
    const list = Array.from({ length: maps }, (_, i) => i);
    for (const i of list) Object.assign(on, { [`tShade${i}`]: this.shade[i].map, [`uTo${i}`]: this.shade[i].to, [`uBox${i}`]: this.shade[i].box });
    const inside = (i: number) => `q = (uTo${i} * vec4(p, 1.)).xyz; if (q.x > uBox${i}.x && q.y > uBox${i}.y && q.x < uBox${i}.z && q.y < uBox${i}.w && q.z < 1.) return ${compare ? `texture(tShade${i}, q)` : `step(q.z, texture(tShade${i}, q.xy).x)`};`;
    return new Pass(on, /* glsl */ `
      varying vec2 vUv; uniform highp sampler2D tOld; uniform mat4 uTurn, uPast; uniform vec3 uEye; uniform vec2 uSize; uniform float uReach, uFrame, uFresh, uOpen, uSteps;
      ${list.map((i) => `uniform highp ${compare ? 'sampler2DShadow' : 'sampler2D'} tShade${i}; uniform mat4 uTo${i}; uniform vec4 uBox${i};`).join('\n')}
      ${WHERE} ${AIR} ${SIFT}
      float lit(vec3 p) { vec3 q; ${list.map(inside).join('\n')} return uOpen; }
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
        gl_FragColor = vec4(mix(sum, old.x, same * .9), min(t, 30000.), 0., 1.);
      }`);
  }

  /** Before the picture is drawn: how clear the day is, and what the sky looks like, whose clouds drift. low: the lowest ground around. */
  ready(r: THREE.WebGLRenderer, sky: Sky, low: number, eye: THREE.Vector3, dt: number) {
    const l = sky.light, u = this.on;
    if ((this.age += dt) > 6 || this.lit !== l) {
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
    u.uUp.value = eye.y - low;
    (u.uSunAt.value as THREE.Vector3).copy(sky.towards);
    (u.uSunLight.value as THREE.Color).copy(sky.sun.color).multiplyScalar(sky.sun.intensity);
  }

  /** After the city is drawn, so that the shadows are the ones that it shows. */
  draw(r: THREE.WebGLRenderer, sky: Sky, eye: THREE.Vector3, size: THREE.Vector2, fresh: boolean, poor: boolean) {
    const maps = sky.shades().filter((s) => s.map).slice(0, MAPS), compare = !maps[0] || (maps[0].map as THREE.DepthTexture).compareFunction != null, kinds = `${maps.length}${compare}`;
    let reach = 60;
    maps.forEach(({ map, matrix, box }, i) => { const s = this.shade[i], e = matrix.elements; s.map.value = map; s.to.value.copy(matrix); s.box.value.set(...box); reach = Math.max(reach, ((box[2] - box[0]) / Math.hypot(e[0], e[4], e[8])) * 0.7); });
    this.on.uReach.value = Math.min(reach, 320);
    if (kinds !== this.kinds) { this.kinds = kinds; this.march.close(); this.march = this.ray(maps.length, compare); }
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
  // Blue light is scattered more than red: what is far away turns blue, and what shines through the haze turns warm.
  vec3 through = exp(-tau * vec3(.86, 1., 1.2));
  // The sun makes the air glow, most of all close around itself.
  float glow = .025 / pow(max(1.5625 - 1.5 * mu, 1e-3), 1.5) + .0167 * (1. + mu * mu);
  vec3 sky = texture2D(tAround, vec2(atan(dir.x, -dir.z) * .159155 + .5, sqrt(clamp(max(dir.y, 0.) + .05, 0., 1.)))).rgb;
  float open_ = mix(.5, 1., smoothstep(30., 900., far_)); // between houses and trees the air sees little of the sky
  return c * through + sky * (1. - through) * open_ + uSunLight * glow * (near_ * 1.5 + uOpen * max(exp(-edge) - exp(-tau), 0.));
}`;
