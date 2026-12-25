import * as THREE from 'three';
import { Pair, Pass, SOUND, WHERE } from './kit';

/** What the eye keeps in mind is one pixel. x: how much brighter or darker than the light asks for, y: how much of the sun is to be seen. */
const EYE = 'uniform highp sampler2D tEye;';
const LEVELS = 6;

/** Measures how bright the picture is, and collects the glow of whatever is much too bright for the film. */
export class Eye {
  readonly pair = new Pair({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  readonly glow = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  private bright: Pass; private smaller: Pass; private larger: Pass; private adapt: Pass;
  constructor(common: Record<string, THREE.IUniform>) {
    this.pair.size(1, 1);
    this.bright = new Pass({ ...common, tPic: { value: null }, tEye: { value: null }, uPx: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector2(2.4, 7) } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uPx, uFrom; uniform float uBase; ${EYE}
      void main() {
        float ev = uBase * texelFetch(tEye, ivec2(0), 0).x, all = 0., light = 0.; vec3 sum = vec3(0.);
        for (int j = -1; j <= 1; j += 2) for (int i = -1; i <= 1; i += 2) {
          vec3 c = min(texture2D(tPic, vUv + vec2(i, j) * uPx).rgb, 200.); float l = dot(c, vec3(.2126, .7152, .0722)), b = max(c.r, max(c.g, c.b)) * ev, w = 1. / (1. + b);
          light += clamp(l * uBase, .004, 1.6); sum += c * ev * smoothstep(uFrom.x, uFrom.y, b) * w; all += w;
        }
        gl_FragColor = vec4(min(sum / all, 12.), log2(light * .25));
      }`);
    const spread = (up: boolean) => new Pass({ tPic: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uStep;
      void main() { vec4 s = texture2D(tPic, vUv) * 4.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) if (i != 0 || j != 0) s += texture2D(tPic, vUv + vec2(i, j) * uStep) * (i == 0 || j == 0 ? 2. : 1.); gl_FragColor = ${up ? 'vec4(s.rgb / 16., .8)' : 's / 16.'}; }`);
    this.smaller = spread(false); this.larger = spread(true);
    Object.assign(this.larger.look, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor });

    this.adapt = new Pass({ ...common, tSmall: { value: null }, tWas: { value: null }, tPic: { value: null }, uSun: { value: new THREE.Vector4() }, uEase: { value: new THREE.Vector2() }, uSpan: { value: new THREE.Vector2(0.6, 1.8) }, uFresh: { value: 1 } }, /* glsl */ `
      uniform sampler2D tSmall, tPic; uniform highp sampler2D tWas; uniform vec4 uSun; uniform vec2 uEase, uSpan; uniform float uFresh, uBase; ${WHERE} ${SOUND}
      void main() {
        // The street in the middle counts most; the rider's own dark gloves at the bottom hardly do.
        float sum = 0., all = 0.;
        for (int j = 0; j < 9; j++) for (int i = 0; i < 12; i++) { vec2 uv = (vec2(i, j) + .5) / vec2(12., 9.), e = (uv - vec2(.5, .5)) * vec2(1.3, 1.6); float w = exp(-dot(e, e) * 2.2) * smoothstep(-.1, .35, uv.y); sum += texture2D(tSmall, uv).a * w; all += w; }
        float want = clamp(exp2((log2(.2) - sum / all) * .5), uSpan.x, uSpan.y);
        // How much of the sun is free: no house or leaf before it, and no thick cloud.
        float free_ = 0.;
        if (uSun.z > 0.) { for (int i = 0; i < 24; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 24.) * .011; vec2 uv = uSun.xy + vec2(cos(a) * r * uSun.w, sin(a) * r); vec3 c = texture2D(tPic, uv).rgb; free_ += step(.99999, texture2D(tDepth, uv).x) * smoothstep(.6, 2.2, max(c.r, c.g) * uBase); } free_ *= uSun.z / 24.; }
        vec2 old = texelFetch(tWas, ivec2(0), 0).xy;
        if (!sound(want)) want = 1.; if (!sound(free_)) free_ = 0.;
        gl_FragColor = uFresh > .5 || !sound(old.x + old.y) ? vec4(want, free_, 0., 1.) : vec4(mix(old.x, want, want < old.x ? uEase.x : uEase.x * .6), mix(old.y, free_, uEase.y), 0., 1.);
      }`);
  }
  size(w: number, h: number) { this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  /** sun: where it stands in the picture, whether it is in view, and height over width. night: from 0 to 1. The eye opens less then, and signs glow that would not by day. */
  run(r: THREE.WebGLRenderer, pic: THREE.Texture, sun: THREE.Vector4, night: number, dt: number, fresh: boolean) {
    const b = this.bright.on, g = this.glow, a = this.adapt.on;
    b.tPic.value = pic; b.tEye.value = this.pair.now.texture; b.uPx.value.set(0.5 / g[0].width, 0.5 / g[0].height); b.uFrom.value.set(2.4 - 1.5 * night, 7 - 3 * night);
    this.bright.run(r, g[0]);
    const step = (p: Pass, from: number, to: number) => { p.on.tPic.value = g[from].texture; p.on.uStep.value.set(1 / g[from].width, 1 / g[from].height); p.run(r, g[to]); };
    for (let i = 1; i < LEVELS; i++) step(this.smaller, i - 1, i);
    this.pair.turn();
    a.tSmall.value = g[LEVELS - 1].texture; a.tWas.value = this.pair.was.texture; a.tPic.value = pic; a.uSun.value.copy(sun); a.uSpan.value.set(0.6 + 0.25 * night, 1.8 - 0.35 * night); a.uFresh.value = fresh ? 1 : 0;
    a.uEase.value.set(1 - Math.exp(-dt * 1.6), 1 - Math.exp(-dt * 14));
    this.adapt.run(r, this.pair.now);
    for (let i = LEVELS - 1; i > 0; i--) step(this.larger, i, i - 1);
  }
}

/** The lens and the film: sharpening, streaks at speed, glow, the star of the sun, darker corners, the curve from light to picture, colours, grain. */
export class Film {
  private pass: Pass; get look() { return this.pass.look; }
  /** How far the camera has come since the last picture and where the rider and the end of his shadow are, all as the camera sees them; how much of the way the film was exposed for. */
  readonly ride = { uGo: { value: new THREE.Vector3() }, uMe: { value: new THREE.Vector3() }, uShadow: { value: new THREE.Vector3() }, uOpen: { value: 0 } };
  constructor(common: Record<string, THREE.IUniform>, glow: THREE.Texture, mark: THREE.Texture) {
    this.pass = new Pass({ ...common, ...this.ride, tMark: { value: mark }, tPic: { value: null }, tEye: { value: null }, tGlow: { value: glow }, uSun: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color() }, uSharp: { value: 0.5 }, uGlow: { value: 0.1 }, uNight: { value: 0 }, uGrain: { value: 1 } }, /* glsl */ `
      varying vec2 vUv; flat varying vec2 vEye; uniform sampler2D tPic, tGlow; uniform vec4 uSun; uniform vec3 uTint; uniform float uSharp, uGlow, uBase, uNight, uGrain, uFrame, uOpen; uniform highp sampler2D tMark; uniform mat4 uPast; uniform vec3 uGo, uMe, uShadow; uniform vec2 uIn; ${WHERE}
      /** The curve of a film: shade stays rich, and what is very bright loses its colour before it turns white. After Troy Sobotka's AgX, with more contrast in the middle. */
      vec3 film(vec3 c) {
        c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * c;
        c = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859) * c;
        vec3 x = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.), x2 = x * x, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232;
        c = pow(max(c, 0.), vec3(mix(1.4, 1.2, uNight))) * 1.075; float g = dot(c, vec3(.2126, .7152, .0722)); c = g + (c - g) * 1.12;
        c = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405) * c;
        return clamp(mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * pow(max(c, 0.), vec3(2.2)), 0., 1.);
      }
      vec3 at(ivec2 p) { return texelFetch(tPic, clamp(p, ivec2(0), textureSize(tPic, 0) - 1), 0).rgb * vEye.x; }
      float soft(vec3 c) { float l = dot(c, vec3(.25, .5, .25)); return l / (1. + l); }
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = at(p);
        // Sharpen as much as the neighbours allow without a bright or dark seam.
        float l = soft(c), n = soft(at(p + ivec2(0, 1))), s = soft(at(p - ivec2(0, 1))), e = soft(at(p + ivec2(1, 0))), w = soft(at(p - ivec2(1, 0))), lo = min(l, min(min(n, s), min(e, w))), hi = max(l, max(max(n, s), max(e, w)));
        float sharp = clamp(l + (l * 4. - n - s - e - w) * uSharp * .25 * smoothstep(0., .02, l), lo * .96, min(hi * 1.04, .998)); c *= sharp / (1. - sharp) / max(l / (1. - l), 1e-4);
        // While the shutter is open the street moves on. Only the way that the camera has come counts, not how it turns, so the middle stays sharp. The rider goes along with it, and so does his shadow.
        if (uOpen > 0.) {
          float z = texelFetch(tPic, p, 0).a, kind = texelFetch(tMark, ivec2(vUv * uIn), 0).z; vec2 size_ = vec2(textureSize(tPic, 0));
          if (z < 150. && (kind < 1.5 || kind > 2.5)) {
            vec3 v = vec3((vUv * 2. - 1.) * uLens.xy * z, -z), b = v + uGo, s = uShadow - uMe; vec2 way = vUv - (b.xy / (max(-b.z, .05) * uLens.xy) * .5 + .5);
            if (kind > .5 && kind < 1.5) { vec4 t = uPast * vec4(v, 1.); way += texelFetch(tMark, ivec2(vUv * uIn), 0).xy - vUv + t.xy / t.w * .5 + .5; } // cars have a way of their own
            way *= uOpen * smoothstep(1.1, 3., length(v - uMe - s * clamp(dot(v - uMe, s) / max(dot(s, s), 1e-4), 0., 1.))); float len = length(way * size_), most = size_.y * .024;
            if (len > .8) {
              way *= min(1., most / len); vec3 sum = c; float all = 1.;
              for (int i = 0; i < 8; i++) { vec2 u = vUv + way * ((float(i) + .5) * .125 - .5); vec4 t = textureLod(tPic, u, 0.); float k = texelFetch(tMark, ivec2(u * uIn), 0).z, w = k > 1.5 && k < 2.5 ? 0. : 1. - smoothstep(.15, .35, abs(t.a / z - 1.)); sum += min(t.rgb * vEye.x, 30.) * w; all += w; }
              c = mix(c, sum / all, smoothstep(.8, 2.5, len));
            }
          }
        }
        c += texture2D(tGlow, vUv).rgb * uGlow;
        if (vEye.y > .004) { // the sun in the lens: a soft burst with thin rays, and two faint ghosts of the lens on the other side of the middle
          vec2 q = (vUv - uSun.xy) / vec2(uSun.w, 1.); float r = length(q), star = 0.;
          for (int i = 0; i < 4; i++) { float a = .35 + float(i) * .7854 + .13 * sin(float(i) * 2.7); vec2 d = vec2(cos(a), sin(a)); float along = dot(q, d); star += exp(-abs(dot(q, vec2(-d.y, d.x))) * (420. + 900. * abs(along))) * exp(-abs(along) * (6. + 4.5 * fract(float(i) * .618 + step(0., along) * .37))); }
          vec3 sun = uTint * vEye.y; c += sun * (star * smoothstep(0., .012, r) * .9 + exp(-r * 26.) * 1.6 + .05 * exp(-r * r * 9.));
          for (int i = 0; i < 2; i++) { vec2 g = (vUv - mix(uSun.xy, vec2(.5), i == 0 ? 1.55 : 2.2)) / vec2(uSun.w, 1.); float k = i == 0 ? .035 : .09, f = length(g) / k; c += sun * vec3(.5, .8, 1.) * .012 * (1. - smoothstep(.82, 1., f)) * (.35 + .65 * f * f); }
        }
        vec2 v = (vUv - .5) * vec2(1.08, .92); float dark = 1. / (1. + dot(v, v) * mix(.8, .5, uNight)); c *= dark * dark;
        // Shade a little cooler, light a little warmer, as film has it.
        float g = dot(c, vec3(.2126, .7152, .0722)); c *= mix(mix(vec3(.935, 1.01, 1.06), vec3(1.035, 1., .945), smoothstep(.015, .55, g)), vec3(1.), uNight * .7);
        c = film(c); g = dot(c, vec3(.2126, .7152, .0722));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        vec2 s2 = gl_FragCoord.xy + 17.31 * mod(uFrame, 61.); float grain = fract(sin(dot(s2, vec2(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(s2, vec2(39.346, 11.135))) * 24634.6345) - 1.;
        gl_FragColor.rgb += grain * mix(.006, .017, smoothstep(0., .12, g) * (1. - smoothstep(.4, 1., g))) * uGrain;
      }`, `flat varying vec2 vEye; varying vec2 vUv; ${EYE} uniform float uBase; void main() { vUv = uv; vec2 e = texelFetch(tEye, ivec2(0), 0).xy; vEye = vec2(e.x * uBase, e.y); gl_Position = vec4(position.xy, 0., 1.); }`);
  }
  run(r: THREE.WebGLRenderer, pic: THREE.Texture, eye: THREE.Texture, sun: THREE.Vector4, tint: THREE.Color, night: number, sharp: number, to: THREE.WebGLRenderTarget | null = null) {
    const u = this.pass.on;
    u.tPic.value = pic; u.tEye.value = eye; u.uSun.value.copy(sun); u.uTint.value.copy(tint); u.uNight.value = night; u.uGlow.value = 0.05 + night * 0.05; u.uSharp.value = sharp;
    this.pass.run(r, to);
  }
}
