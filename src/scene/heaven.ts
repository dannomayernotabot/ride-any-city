import * as THREE from 'three';
import type { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { draw, pass, warm } from './shade';

// The sky is a picture of the whole dome: sunlight scattered by air, fair-weather clouds with depth, thin ice clouds far above them. It is far too much work for every frame,
// so it is drawn once in a rough version, and then again in good quality, a small piece with each frame, and faded in. After a while the next one follows, in which the clouds have moved on.

const little = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const W = little ? 2048 : 4096, H = little ? 512 : 1024, COLUMNS = 32, ROWS = 8;
/** Seconds between two skies, and how long one takes to fade into the next. */
const REST = 40, FADE = 25;

export interface Weather {
  /** Height of the sun as the air sees it, in degrees. After sunset it is below the horizon. */ rise: number;
  /** How bright the sky is, how much haze there is in it (1 is a clear day), and by how much it is lightened with grey. */ sky: number; haze: number; pale: number;
  /** Part of the sky that is covered by low clouds, how thick they are in metres, how much light they swallow, and how slowly they get thicker from the edge inwards (0.2 is a heap, 1 a sheet). */ cover: number; thick: number; dense: number; soft: number;
  /** Ice clouds high up, 0 to 1. */ cirrus: number;
  /** Light on the clouds from the sun, and from the town below at night. */ glow: number; town: number;
}

/** Where a direction is found in the picture. There are more rows near the horizon, where clouds are small. The seam of the picture shows no line, because the level is named and not worked out from the neighbours. */
export const DOME = /* glsl */ `
uniform sampler2D uLxSky;
vec2 lxDomeAt(vec3 d) { return vec2(atan(d.z, d.x) * .15915494 + .5, sqrt(clamp(asin(clamp(d.y, 0., 1.)) * .63661977, 0., 1.))); }
/** The sky that something mirrors. r: unit direction. blur: 0 is a clean pane, 5 is damp ground. */
vec3 lxSkyAt(vec3 r, float blur) { return textureLod(uLxSky, lxDomeAt(r), blur).rgb; }`;

const NOISE3 = /* glsl */ `
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float f3(vec3 p, int n) { float a = .5, s = 0.; for (int i = 0; i < 6; i++) { if (i >= n) break; s += a * n3(p); p = p * 2.07 + 11.3; a *= .5; } return s; }`;

const SKY = /* glsl */ `
varying vec2 vUv; uniform vec3 uSun, uLight; uniform vec4 uAir, uCloud, uMore; uniform float uTime; uniform int uFine; uniform sampler2D uPhoto; uniform vec2 uTurn; // uAir: brightness, haze, pale, town; uCloud: cover, thickness, density, cirrus; uMore: glow, base height, softness
${NOISE3}
const float R = 6360e3, TOP = 6440e3;
/** Height over the ground t metres along d. The way over the middle of the earth would be too coarse for 32 bits. */
float highAt(float t, vec3 d) { return 80. + t * d.y + t * t * (1. - d.y * d.y) / (2. * R); }
float outOf(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; return h < 0. ? -1. : -b + sqrt(h); }
/** How much air, haze and ozone lies at a height. */
vec3 airAt(float h) { return vec3(exp(-h / 8000.), exp(-h / 1300.) * uAir.y, max(0., 1. - abs(h - 25000.) / 15000.)); }
const vec3 BLUE = vec3(5.8e-6, 13.5e-6, 33.1e-6), OZONE = vec3(.65e-6, 1.88e-6, .085e-6); const float DUST = 6e-6;
vec3 lost(vec3 a) { return exp(-(BLUE * a.x + DUST * 1.1 * a.y + OZONE * a.z)); }
vec3 toSun(vec3 p) {
  // The earth is in the way after sunset.
  float b = dot(p, uSun), c = dot(p, p) - R * R; if (b < 0. && b * b > c) return vec3(0.);
  float L = outOf(p, uSun, TOP) / 6.; vec3 a = vec3(0.); for (int i = 0; i < 6; i++) a += airAt(length(p + uSun * (float(i) + .5) * L) - R) * L; return lost(a);
}
float hg(float m, float g) { float k = 1. + g * g - 2. * g * m; return (1. - g * g) / (12.566 * k * sqrt(k)); }
vec3 air(vec3 d) {
  vec3 o = vec3(0., R + 80., 0.); float L = outOf(o, d, TOP), was = 0., m = dot(d, uSun); vec3 sum = vec3(0.), many = vec3(0.), a = vec3(0.);
  float ray = .0596831 * (1. + m * m), mie = mix(hg(m, .76), hg(m, -.1), .25);
  for (int i = 0; i < 18; i++) { // short steps near the ground, where most of the air is
    float t = L * pow((float(i) + 1.) / 18., 2.2), s = t - was; vec3 p = o + d * (was + s * .5), q = airAt(length(p) - R) * s; a += q * .5; vec3 sun = toSun(p), here = lost(a); a += q * .5; was = t;
    sum += here * sun * (BLUE * q.x * ray + DUST * q.y * mie); many += here * (sun + .02) * (BLUE * q.x + DUST * q.y) * .055; // light that is scattered more than once comes from everywhere
  }
  vec3 c = (sum + many) * uAir.x; return mix(c, vec3(dot(c, vec3(.3, .59, .11))), uAir.z);
}
/** How thick the cloud is at a point. h: height in the layer from 0 to 1. */
float cloud(vec3 p, float h, int detail) {
  vec3 w = p + vec3(uTime * 9., 0., uTime * 4.); float big = f3(vec3(w.xz / 5200., 3.7), 3) * 1.14, field = smoothstep(.25, .8, n3(vec3(w.xz / 21000., 9.1))) * .16;
  // Flat below, heaped above: the higher up, the more is needed to be cloud.
  float need = 1. - uCloud.x - field + h * h * .3 * (1. - uCloud.x * .6), d = big - need * .82; if (d < -.12) return 0.;
  d += (f3(w / vec3(900., 700., 900.) + 5., detail > 3 ? 4 : 3) - .47) * .5; if (d <= 0.) return 0.;
  if (detail > 3) { float puff = 1. - abs(2. * f3(w / 230. + 2., 4) * 1.07 - 1.); d -= puff * puff * .2 * (1. - smoothstep(.08, .4, d)); }
  return smoothstep(0., uMore.z, d) * smoothstep(0., .09, h) * (1. - smoothstep(.82, 1., h));
}
void main() {
  float up = vUv.y * vUv.y * 1.5707963, a = (vUv.x - .5) * 6.2831853; vec3 d = vec3(cos(a) * cos(up), sin(up), sin(a) * cos(up));
  if (uTurn.y > 0.) { gl_FragColor = vec4(texture2D(uPhoto, vec2(fract(vUv.x + uTurn.x), .5 + up / 3.14159265)).rgb * uTurn.y, 1.); return; }
  vec3 sky = air(d), o = vec3(0., R + 80., 0.); float m = dot(d, uSun), veil = 1.; vec3 c = sky, above = air(normalize(vec3(.2, 1., .1))) * 3.;
  // After sunset the sun still shines on whatever is high enough.
  float rise = degrees(asin(uSun.y)); vec3 high = mix(uLight, vec3(dot(uLight, vec3(.3, .59, .11))), .3) * uMore.x, sunny = high * smoothstep(-1.8, -.6, rise), iced = high * smoothstep(-4.8, -2.4, rise);
  // Ice clouds: long threads that the wind has drawn out.
  if (uCloud.w > 0. && up > .015) {
    float t = outOf(o, d, R + 9000.); vec2 p = (d * t).xz / 9000.; p = mat2(.82, .57, -.57, .82) * p; vec2 q = p + (vec2(f3(vec3(p * .7, 1.), 4), f3(vec3(p * .7, 8.), 4)) - .5) * .4;
    float thread = f3(vec3(q * vec2(.5, 4.2), 2.), 6) * .72 + f3(vec3(p * 5.5, 4.), 4) * .28, k = smoothstep(.5, .95, thread + .24 * f3(vec3(q * .33, 5.), 3) * 1.1) * smoothstep(.34, .62, f3(vec3(p * .28, 15.), 3) + .1) * uCloud.w;
    k *= .6 * smoothstep(.015, .16, up); c = mix(c, iced * (.13 + .5 * hg(m, .62)) + sky * .6, k); veil *= 1. - k * .75;
  }
  // The clouds below them, step by step from here to there.
  float t0 = outOf(o, d, R + uMore.y), t1 = outOf(o, d, R + uMore.y + uCloud.y);
  if (uCloud.x > 0. && t0 < 95000.) {
    int n = uFine > 0 ? 72 : 20; t1 = min(t1, t0 + uCloud.y * 9.); float s = (t1 - t0) / float(n), t = t0 + s * h31(vec3(gl_FragCoord.xy, 3.)), T = 1., deep = 0., weight = 0.; vec3 sum = vec3(0.);
    float lobe0 = mix(hg(m, .78), hg(m, -.2), .3), lobe1 = mix(hg(m, .5), hg(m, -.1), .4), lobe2 = .0796;
    for (int i = 0; i < 72; i++) {
      if (i >= n || T < .012) break;
      vec3 p = d * t; float h = clamp((highAt(t, d) - uMore.y) / uCloud.y, 0., 1.); p.y = h * uCloud.y; float k = cloud(p, h, uFine > 0 ? 4 : 3);
      if (k > .002) {
        float shade = 0., l = 70.; vec3 q = p;
        for (int j = 0; j < 6; j++) { q += uSun * l; float g = q.y / uCloud.y; if (g > 1. || (g < 0. && uSun.y < 0.)) break; shade += cloud(q, clamp(g, 0., 1.), 3) * l; l *= 1.75; }
        // Light that bounces around in the cloud gets deeper into it than light that comes straight from the sun.
        float o_ = shade * uCloud.z, sun = exp(-o_) * lobe0 + .55 * exp(-o_ * .28) * lobe1 + .55 * exp(-o_ * .09) * lobe2, take = 1. - exp(-k * uCloud.z * s);
        vec3 light = sunny * sun * 3.1 + above * (.07 + .17 * h) + uAir.w * vec3(1., .72, .46) * (1. - h) * .5 + sky * .12;
        sum += T * take * light; deep += T * take * t; weight += T * take; T *= 1. - take;
      }
      t += s;
    }
    if (weight > .001) { float far_ = exp(-pow(deep / weight / 42000., 1.3)); vec3 body = sum / weight; body = mix(vec3(dot(body, vec3(.3, .59, .11))), body, 1. - uAir.z * .6); float k = weight * smoothstep(.0, .03, up); c = mix(c, mix(sky, body, far_), k); veil *= pow(1. - k, 3.); }
  }
  c += uAir.w * vec3(1., .62, .34) * .22 * exp(-up * 7.);
  gl_FragColor = vec4(max(c, 0.), veil);
}`;

export class Heaven {
  private skies = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }));
  // Store half floats like the other skies. Only full floats are portable for reading them back.
  private rough = new THREE.WebGLRenderTarget(512, 192, { internalFormat: 'RGBA16F', type: THREE.FloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  /** Both skies mixed as they are seen now, with smaller and smaller copies for whatever mirrors them blurred. */ readonly mirror = new THREE.WebGLRenderTarget(1024, 384, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private quad: FullScreenQuad; private copy: FullScreenQuad; private both: FullScreenQuad; private stale = 0; private u: Record<string, THREE.IUniform>;
  /** The sky that is seen, the one that comes next, and how much of that shows already. */ readonly now = { value: this.skies[0].texture }; readonly next = { value: this.skies[1].texture }; readonly mix = { value: 0 };
  /** Until the great shader is ready, a plain blend of two colours stands in. */ private plain: FullScreenQuad; private ready = false; private first = false;
  private piece = -1; private rest = 0; private fade = FADE; private clock = 300; private shown = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    if (W > renderer.capabilities.maxTextureSize) for (const sky of this.skies) sky.setSize(W / 2, H / 2);
    this.u = { uSun: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color() }, uAir: { value: new THREE.Vector4() }, uCloud: { value: new THREE.Vector4() }, uMore: { value: new THREE.Vector4() }, uTime: { value: 0 }, uFine: { value: 0 }, uPhoto: { value: null }, uTurn: { value: new THREE.Vector2() } };
    this.quad = pass(this.u, SKY);
    this.copy = pass({ tPic: { value: this.rough.texture } }, 'varying vec2 vUv; uniform sampler2D tPic; void main(){ gl_FragColor = texture2D(tPic, vUv); }');
    this.plain = pass({ uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() } }, 'varying vec2 vUv; uniform vec3 uTop, uLow; void main(){ gl_FragColor = vec4(mix(uLow, uTop, 1. - pow(1. - sin(vUv.y * vUv.y * 1.5707963), 3.2)), 1.); }');
    this.both = pass({ tNow: this.now, tNext: this.next, uMix: this.mix }, 'varying vec2 vUv; uniform sampler2D tNow, tNext; uniform float uMix; void main(){ gl_FragColor = mix(texture2D(tNow, vUv), texture2D(tNext, vUv), uMix); }');
    void warm(renderer, [[this.quad, this.rough], [this.copy, this.skies[0]], [this.both, this.mirror]]).then(() => { this.ready = true; });
  }
  /** Takes a photograph of the sky all around (as wide as 360 degrees, twice as wide as high, in linear light) in place of the drawn one. bearing: where its sun stands, in degrees. null: draws again. */
  photo(picture: THREE.Texture | null, bearing = 0, bright = 1) { this.u.uPhoto.value = picture; this.bearing = bearing; this.u.uTurn.value.y = picture ? bright : 0; }
  private bearing = 0;

  /** A new time of day, at once. top and low: about how it looks high up and near the horizon, for as long as nothing better is there. Returns how it really looks there. */
  set(towards: THREE.Vector3, light: THREE.Color, w: Weather, top: THREE.Color, low: THREE.Color, later: boolean) {
    const u = this.u, r = this.renderer, flat = Math.hypot(towards.x, towards.z) || 1, h = (w.rise * Math.PI) / 180;
    u.uSun.value.set((towards.x / flat) * Math.cos(h), Math.sin(h), (towards.z / flat) * Math.cos(h)); u.uLight.value.copy(light); u.uAir.value.set(w.sky, w.haze, w.pale, w.town); u.uCloud.value.set(w.cover, w.thick, w.dense, w.cirrus); u.uMore.value.set(w.glow, 1100, w.soft, 0);
    u.uTurn.value.x = (this.bearing - 90) / 360 - Math.atan2(towards.z, towards.x) / (Math.PI * 2);
    u.uFine.value = 0; u.uTime.value = this.clock;
    const p = (this.plain.material as THREE.ShaderMaterial).uniforms; p.uTop.value.copy(top); p.uLow.value.copy(low);
    draw(r, this.ready ? this.quad : this.plain, this.rough); draw(r, this.copy, this.skies[this.shown]); this.first = !this.ready;
    this.piece = 0; this.mix.value = 0; this.rest = 0; this.fade = 0.5; draw(r, this.both, this.mirror);
    return this.look(later);
  }
  /** The colours of the rough picture: a row high up, one just above the horizon. */
  private look(later = true) {
    const r = this.renderer, row = async (y: number) => {
      const a = new Float32Array(512 * 4), c = new THREE.Color(0);
      // At startup read the colours before the city fills the queue. On a change of light let the ride go on meanwhile.
      if (later) await r.readRenderTargetPixelsAsync(this.rough, 0, y, 512, 1, a);
      else r.readRenderTargetPixels(this.rough, 0, y, 512, 1, a);
      for (let i = 0; i < a.length; i += 4) { c.r += a[i] / 512; c.g += a[i + 1] / 512; c.b += a[i + 2] / 512; }
      return c;
    };
    r.setRenderTarget(null);
    return Promise.all([row(165), row(34)]);
  }
  /** A little more of the next sky with each frame. Returns its colours when the first real one has taken the place of the plain blend. */
  update(dt: number) {
    this.clock += dt;
    if (!this.ready) return null;
    if (this.piece >= 0) {
      const to = this.skies[1 - this.shown], w = to.width / COLUMNS, h = to.height / ROWS;
      this.u.uFine.value = 1; if (!this.piece) this.u.uTime.value = this.clock;
      // The first good one is wanted soon.
      to.scissorTest = true;
      for (let n = this.fade < FADE ? 8 : 1; n && this.piece >= 0; n--) { to.scissor.set((this.piece % COLUMNS) * w, Math.floor(this.piece / COLUMNS) * h, w, h); draw(this.renderer, this.quad, to); if (++this.piece === COLUMNS * ROWS) this.piece = -1; }
      to.scissorTest = false; this.renderer.setRenderTarget(null);
      return null;
    }
    if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0) this.piece = 0; return null; }
    this.mix.value = Math.min(1, this.mix.value + dt / this.fade);
    if ((this.stale += dt) > this.fade / 40 || this.mix.value === 1) { this.stale = 0; draw(this.renderer, this.both, this.mirror); this.renderer.setRenderTarget(null); }
    if (this.mix.value < 1) return null;
    this.shown = 1 - this.shown; this.now.value = this.skies[this.shown].texture; this.next.value = this.skies[1 - this.shown].texture; this.mix.value = 0; this.rest = REST; this.fade = FADE;
    if (!this.first) return null;
    this.first = false; this.u.uFine.value = 0; draw(this.renderer, this.quad, this.rough); return this.look();
  }
}
