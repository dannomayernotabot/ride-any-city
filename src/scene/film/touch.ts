import * as THREE from 'three';
import type { Sky } from '../sky';
import { HALF, Pass, SPLIT, WHERE } from './kit';
import { LOOK } from './mirror';

const MAPS = [0, 1, 2];
/** How much of the sun reaches a point of the world: lit(p). Asks the shadow maps, the sharpest first. Beyond them it is uOpen. */
export const LIT = /* glsl */ `
${MAPS.map((i) => `uniform highp sampler2DShadow tShade${i}; uniform mat4 uTo${i}; uniform vec4 uBox${i};`).join('\n')}
float lit(vec3 p) { vec3 q; ${MAPS.map((i) => `q = (uTo${i} * vec4(p, 1.)).xyz; if (q.x > uBox${i}.x && q.y > uBox${i}.y && q.x < uBox${i}.z && q.y < uBox${i}.w && q.z < 1.) return texture(tShade${i}, q);`).join('\n')} return uOpen; }`;

/** The three shadow maps as LIT needs them. One that is not there yet covers nothing, so the shaders never have to be written anew. */
export class Sunlit {
  readonly on: Record<string, THREE.IUniform> = {}; /** How many metres the widest map covers. */ reach = 60;
  private list = MAPS.map(() => ({ map: { value: null as THREE.Texture | null }, to: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4() } }));
  constructor() { this.list.forEach((s, i) => Object.assign(this.on, { [`tShade${i}`]: s.map, [`uTo${i}`]: s.to, [`uBox${i}`]: s.box })); }
  /** Call it after the city is drawn, so that the shadows are the ones that it shows. */
  update(sky: Sky) {
    this.reach = 60;
    sky.shades().forEach(({ map, matrix, box }, i) => { const s = this.list[i], e = matrix.elements; s.map.value = map; s.to.value.copy(matrix); s.box.value.set(...box); this.reach = Math.max(this.reach, ((box[2] - box[0]) / Math.hypot(e[0], e[4], e[8])) * 0.7); });
  }
}

/**
 * Where things touch. For one point in four: how much of the sky the neighbourhood hides (x), how much of the light there comes from the sun (y), and whether
 * something small stands between it and the sun (z). A shadow map leaves a gap under wheels, shoes and kerbs, and this closes it. The second picture is what wet ground mirrors, see mirror.ts.
 */
export class Touch {
  readonly out = new THREE.WebGLRenderTarget(4, 4, { count: 2, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); private pass: Pass;
  constructor(common: Record<string, THREE.IUniform>, sun: Sunlit, open: THREE.IUniform, mark: THREE.Texture) {
    this.out.textures[1].type = THREE.HalfFloatType;
    this.pass = new Pass({ ...common, ...sun.on, uOpen: open, tMark: { value: mark }, tWas: { value: null }, uSteps: { value: 0 }, uEye: { value: new THREE.Vector3() }, uSunV: { value: new THREE.Vector3() }, uShare: { value: new THREE.Vector2() } }, /* glsl */ `
      uniform vec2 uShare; uniform vec3 uEye, uSunV; uniform mat4 uTurn; uniform float uFrame, uOpen; layout(location = 1) out highp vec4 gMirror; ${WHERE} ${HALF} ${LOOK} ${LIT}
      vec3 seen(vec2 uv) { vec2 m = floor(uv * uIn) + .5; return place(m / uIn, texelFetch(tDepth, clamp(ivec2(m), ivec2(0), ivec2(uIn) - 1), 0).x); }
      float bow(float c) { return acos(clamp(c, -1., 1.)); }
      void main() {
        gl_FragColor = vec4(1., 0., 1., 1.); gMirror = vec4(0.);
        ivec2 c = whole_(ivec2(gl_FragCoord.xy)); vec2 px = 1. / uIn, at = (vec2(c) + .5) * px; float d = texelFetch(tDepth, c, 0).x; if (d >= ${SPLIT}) return;
        vec3 p = place(at, d), luck = luck_(uFrame); float far_ = -p.z; if (uSteps > 0.) { vec4 m = texelFetch(tMark, c, 0); if (m.z < .5 && m.w > .01) gMirror = mirror_(at, p, m, luck); }
        if (far_ > 1000.) return; // out there depth comes in steps of metres, which look like black specks on the sea
        vec3 r = seen(at + vec2(px.x, 0.)), l = seen(at - vec2(px.x, 0.)), t = seen(at + vec2(0., px.y)), b = seen(at - vec2(0., px.y));
        vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b, n = normalize(cross(dx, dy)), v = normalize(-p);
        float steep = max(abs(dx.z), abs(dy.z)), layer = steep * max(dot(n, v), 0.) * 3.2; if (steep > far_ * (.02 + far_ * .0015)) return; // a rim one point wide: its neighbours belong to something else, so nobody knows its slope
        float noise = luck.x, noise2 = luck.y;

        // The horizon in two directions and their opposites, and how much of the sky lies above it. After Jimenez and others, Practical Realtime Strategies for Accurate Indirect Occlusion.
        float reach = mix(1.2, 3.5, smoothstep(4., 70., far_)), span = clamp(reach / (far_ * uLens.y * 2.), 3. * px.y, .22), open_ = 0.;
        for (int i = 0; i < 2; i++) {
          float a = (noise + float(i)) * 1.570796; vec2 way = vec2(cos(a), sin(a)); vec3 dir = vec3(way, 0.), side = dir - dot(dir, v) * v, axis = normalize(cross(side, v)), flat_ = n - axis * dot(n, axis);
          float len = length(flat_), lean = sign(dot(side, flat_)) * bow(dot(flat_, v) / max(len, 1e-4)), low0 = cos(lean + 1.570796), low1 = cos(lean - 1.570796), h0 = low0, h1 = low1; way *= span * vec2(px.x / px.y, 1.);
          for (int k = 0; k < 4; k++) {
            float f = (float(k) + noise2) * .25; vec2 o = way * f * f; o += sign(o) * px * .6; vec3 q = seen(at + o) - p, s = seen(at - o) - p; float lq = length(q), ls = length(s);
            // Only what rises above the ground there hides anything. Paint, rails and tar lie in layers that are pushed towards the eye by up to three rows of points, see surface() in ground.ts, which at a flat angle looks like a wall.
            float up0 = smoothstep(.06, .22, (dot(q, n) - layer) / lq) * (1. - smoothstep(reach * .4, reach, lq)), up1 = smoothstep(.06, .22, (dot(s, n) - layer) / ls) * (1. - smoothstep(reach * .4, reach, ls));
            h0 = max(h0, mix(low0, dot(q, v) / lq, up0)); h1 = max(h1, mix(low1, dot(s, v) / ls, up1));
          }
          float a0 = bow(h0), a1 = -bow(h1); open_ += len * .25 * (2. * cos(lean) + 2. * (a0 + a1) * sin(lean) - cos(2. * a0 - lean) - cos(2. * a1 - lean));
        }
        float ao = mix(pow(clamp(open_ * .5, 0., 1.), 1.55), 1., smoothstep(400., 1000., far_));

        // Towards the sun through the depth picture, only as far as the shadow maps leave a gap.
        float faces = max(dot(n, uSunV), 0.) * uShare.x, share = 0., free_ = 1.;
        if (faces > .02 * uShare.y) {
          faces *= lit(uEye + mat3(uTurn) * (p + n * (.03 + far_ * .002) + uSunV * (.05 + far_ * .004))); share = faces / (faces + uShare.y);
          if (share > .08) {
            float len = .12 + far_ * .025, lift = .006 + far_ * .0016, thick = .1 + far_ * .02; vec3 s = p + n * (lift + layer); lift += steep * 3.2; thick += lift;
            for (int k = 0; k < 8; k++) {
              float f = (float(k) + noise2) * .125; vec3 q = s + uSunV * len * f; vec2 uv = q.xy / (-q.z * uLens.xy) * .5 + .5; if (q.z > -.1 || any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) break;
              float behind = -q.z - away(texelFetch(tDepth, ivec2(uv * uIn), 0).x); if (behind > lift && behind < thick) { free_ = smoothstep(.55, 1., f); break; }
            }
          }
        }
        gl_FragColor = vec4(ao, share, free_, 1.);
      }`);
  }
  /** sun: towards it, as the camera sees it. power, sky: how bright the sun lights what faces it, and the sky. was: the last finished picture. steps: how carefully to look for what is mirrored, 0 for not at all. */
  run(r: THREE.WebGLRenderer, eye: THREE.Vector3, sun: THREE.Vector3, power: number, sky: number, was: THREE.Texture, steps: number) {
    const u = this.pass.on; u.uEye.value.copy(eye); u.uSunV.value.copy(sun); u.uShare.value.set(power, sky); u.tWas.value = was; u.uSteps.value = steps;
    this.pass.run(r, this.out);
  }
  /** No shade, no small shadows, no mirrors. */
  clear(r: THREE.WebGLRenderer) { const gl = r.getContext() as WebGL2RenderingContext; r.setRenderTarget(this.out); gl.clearBufferfv(gl.COLOR, 0, [1, 0, 1, 1]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); }
}
