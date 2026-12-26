import * as THREE from 'three';
import { Pair, Pass, SOUND, WHERE } from './kit';

/** Where the camera trembles to within a pixel, frame after frame: spots that fill it evenly. */
export function tremble(n: number, of: number): [number, number] {
  const spot = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b); return r; };
  return [spot((n % of) + 1, 2) - 0.5, spot((n % of) + 1, 3) - 0.5];
}

/**
 * Gathers the frames. Each one sees every pixel at another spot, so together they know more than one of them: edges get smooth,
 * and a picture drawn small comes out in full size. What an old frame knows is moved to where it is now, and doubted where the
 * new one shows something else.
 */
export class Steady {
  readonly pair = new Pair({ type: THREE.HalfFloatType, depthBuffer: false });
  private pass: Pass;
  constructor(common: Record<string, THREE.IUniform>, pic: THREE.Texture, mark: THREE.Texture) {
    this.pass = new Pass({ ...common, tPic: { value: pic }, tMark: { value: mark }, tWas: { value: null }, uOut: { value: new THREE.Vector2() }, uBlend: { value: 0 }, uStill: { value: 0 }, uFresh: { value: 1 }, uScale: { value: 1 } }, /* glsl */ `
      varying vec2 vUv; uniform sampler2D tPic; uniform highp sampler2D tMark, tWas; uniform vec2 uIn, uOut, uJit; uniform mat4 uPast; uniform float uBlend, uStill, uFresh, uScale, uBase;
      ${WHERE} ${SOUND}
      // Brightness and two colour differences, squeezed so that a lamp does not outweigh everything around it.
      vec3 pack(vec3 c) { c *= uBase; c /= 1. + max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(.25, .5, .25)), .5 * (c.r - c.b), dot(c, vec3(-.25, .5, -.25))); }
      vec3 unpack(vec3 y) { float t = y.x - y.z; vec3 c = max(vec3(t + y.y, y.x + y.z, t - y.y), 0.); return c / (uBase * max(1. - max(c.r, max(c.g, c.b)), 2e-3)); }
      /** The old picture, sharp although it is read between its pixels. near: the same without its grain. */
      vec3 before(vec2 uv, out vec3 near) {
        vec2 p = uv * uOut, m = floor(p - .5) + .5, f = p - m, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), c = f * (.5 + f * (2. - 1.5 * f)), d = f * f * (-.5 + .5 * f), w = b + c;
        vec2 p0 = (m - 1.) / uOut, p3 = (m + 2.) / uOut, p1 = (m + c / w) / uOut;
        vec4 s = vec4(pack(textureLod(tWas, p1, 0.).rgb), 1.), n0 = vec4(pack(textureLod(tWas, vec2(p1.x, p0.y), 0.).rgb), 1.), n1 = vec4(pack(textureLod(tWas, vec2(p1.x, p3.y), 0.).rgb), 1.), n2 = vec4(pack(textureLod(tWas, vec2(p0.x, p1.y), 0.).rgb), 1.), n3 = vec4(pack(textureLod(tWas, vec2(p3.x, p1.y), 0.).rgb), 1.);
        near = (s + n0 + n1 + n2 + n3).rgb * .2; s = s * w.x * w.y + (n0 * a.y + n1 * d.y) * w.x + (n2 * a.x + n3 * d.x) * w.y; return s.rgb / s.a;
      }
      void main() {
        vec2 p = vUv * uIn; ivec2 c = ivec2(floor(p + uJit)), top = ivec2(uIn) - 1, at = c; vec4 wire = vec4(0.); float near_ = 2., all = 0., most = 0.;
        vec3 sum = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), lo = vec3(9.), hi = vec3(-9.);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          ivec2 q = clamp(c + ivec2(i, j), ivec2(0), top); vec3 s = pack(texelFetch(tPic, q, 0).rgb); vec2 d = vec2(q) + .5 - uJit - p; float w = exp(-dot(d, d) * uScale), z = texelFetch(tDepth, q, 0).x;
          sum += s * w; all += w; most = max(most, w); m1 += s; m2 += s * s; lo = min(lo, s); hi = max(hi, s); if (z < near_ || (z == near_ && q == c)) { near_ = z; at = q; }
          vec4 k = texelFetch(tMark, q, 0); if (k.z > 2.5) wire = k;
        }
        // The way of the nearest thing around counts, or edges would be torn off what they belong to.
        vec2 uv = (vec2(at) + .5 - uJit) / uIn; vec4 mark = wire.z > .5 && texelFetch(tMark, at, 0).z < .5 ? wire : texelFetch(tMark, at, 0), then_ = uPast * vec4(place(uv, near_), 1.); float far_ = away(near_); far_ = sound(far_) ? min(far_, 6e4) : 6e4; // what is kept has room for no more, and the far mountains would become endless
        vec2 way = mark.z > .5 ? mark.xy : uv - (then_.xy / then_.w * .5 + .5), was = vUv - way; float moved = length(way * uOut), move = clamp(moved * 1.5 - .1, 0., 1.);
        vec3 now = sum / all, mean = m1 / 9., wide = sqrt(max(m2 / 9. - mean * mean, 0.));
        if (uFresh > .5 || any(lessThan(was, vec2(0.))) || any(greaterThan(was, vec2(1.)))) { gl_FragColor = vec4(unpack(now), far_); return; }
        // Where the light has changed, as on the road in front of a car, the old picture gets the new light and keeps its grain. Else the limits below would turn every bright grain into a square.
        vec3 near, old = before(was, near), more = mean - near;
        // A street was just rebuilt. Dissolve the old view only where the camera and the subject are still.
        if (uBlend > 0. && moved < .5 && mark.z < .5) { gl_FragColor = vec4(unpack(mix(now, old, uBlend)), far_); return; }
        old += more * smoothstep(.6, 1.4, abs(more.x) / (wide.x + .003));
        // Standing still, an old picture may differ more: wires and far windows are there in one frame and gone in the next.
        vec3 room = min(wide * mix(2.4, 1.05, move), max(hi - mean, mean - lo)) + 2e-4, o = old - mean, k3 = abs(o / room); float k = max(k3.x, max(k3.y, k3.z)); if (k > 1.) old = mean + o / k;
        // What was hidden behind something nearer has no past worth keeping.
        float hidden = move * smoothstep(.12, .4, 1. - textureLod(tWas, was, 0.).a / (mark.z > .5 ? far_ : min(then_.w, 6e4))), share = mix(max(1. / (uStill + 2.), .045), .1, move) * mix(1., .35 + .65 * most, step(uScale, 1.7));
        old = mix(old, now, max(share, hidden * .45));
        vec3 r = unpack(old); gl_FragColor = vec4(sound(r) ? r : unpack(now), far_);
      }`);
  }
  /** still: for how many frames the camera has not moved. */
  run(r: THREE.WebGLRenderer, still: number, fresh: boolean, scale: number, blend = 0) {
    const u = this.pass.on; this.pair.turn();
    u.uBlend.value = blend; u.tWas.value = this.pair.was.texture; u.uStill.value = still; u.uFresh.value = fresh ? 1 : 0; u.uScale.value = scale > 0.95 ? 2.2 : 1.6; u.uOut.value.set(this.pair.now.width, this.pair.now.height);
    this.pass.run(r, this.pair.now);
  }
}
