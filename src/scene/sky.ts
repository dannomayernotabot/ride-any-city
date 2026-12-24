import * as THREE from 'three';
import { Surroundings, town } from './around';
import { DOME, Heaven, type Weather } from './heaven';
import { LIT, lit } from './light';
import { NOISE, world } from './materials';
import { Shade } from './shade';

export interface Light {
  name: string;
  /** Height of the sun above the horizon and its compass bearing in Seattle, in degrees. Sky.place turns it for other towns. */ sun: [number, number];
  /** The power is what arrives on a thing that faces the sun. */ sunColour: number; sunPower: number;
  /** How much wider the soft edge of a shadow gets with each metre between a thing and its shadow. */ soft: number;
  /** What the sky looks like. */ sky: Weather;
  /** Colour of the light that comes from overhead and from the horizon, and how much of it. Shade gets its light from there. */ top: number; low: number; give: number;
  /** Colour of the ground on average, for what it throws back where nothing better is known. */ ground: number;
  /** How fast things fade with distance, one over metres. */ air: number;
  night: number; wet: number; exposure: number; lamps?: number;
}

export const LIGHTS: Light[] = [
  { name: 'October afternoon', sun: [17, 234], sunColour: 0xffc184, sunPower: 19, soft: 0.009, top: 0x2f69b0, low: 0xc6cfd6, give: 1.3, ground: 0x77736c, air: 1 / 14000, night: 0, wet: 0.35, exposure: 0.74,
    sky: { rise: 17, sky: 13, haze: 1, pale: 0.03, cover: 0.38, thick: 1100, dense: 0.016, soft: 0.2, cirrus: 0.45, glow: 0.5, town: 0 } },
  { name: 'Silver overcast', sun: [38, 190], sunColour: 0xe6ecf0, sunPower: 0.7, soft: 0.09, top: 0xaab4bc, low: 0xc3cacf, give: 1.35, ground: 0x6f7072, air: 1 / 6000, night: 0.12, wet: 0.55, exposure: 1.1,
    sky: { rise: 38, sky: 5, haze: 3, pale: 0.6, cover: 0.86, thick: 600, dense: 0.009, soft: 1.1, cirrus: 0, glow: 3.4, town: 0 } },
  { name: 'Blue hour', sun: [9, 250], sunColour: 0xff9d70, sunPower: 0.3, soft: 0.06, top: 0x1b3768, low: 0x7183a6, give: 1.2, ground: 0x4e5058, air: 1 / 12000, night: 0.82, wet: 0.4, exposure: 1.7,
    sky: { rise: -4, sky: 130, haze: 0.8, pale: 0.03, cover: 0.36, thick: 800, dense: 0.012, soft: 0.25, cirrus: 0.4, glow: 2.5, town: 0.01 } },
  { name: 'Wet night', sun: [38, 205], sunColour: 0x9db7e8, sunPower: 0.1, soft: 0.02, top: 0x060b18, low: 0x26304a, give: 3.2, ground: 0x2c2d33, air: 1 / 9000, night: 1, wet: 1, exposure: 1.7,
    sky: { rise: 38, sky: 0.16, haze: 1.2, pale: 0.1, cover: 0.5, thick: 900, dense: 0.014, soft: 0.25, cirrus: 0.3, glow: 1, town: 0.022 } },
];

// Light across the slope instead of into the rider's eyes. Clear mountain air
// keeps the cuts through the trees legible from the other side of the valley.
const WINTER: Light[] = [
  { ...LIGHTS[0], name: 'Winter sun', sun: [29, 125], sunColour: 0xffe6c5, sunPower: 10.5, top: 0x518ad7, low: 0xb5cdef, give: 1.12,
    ground: 0xbacfe8, air: 1 / 48000, wet: 0.06, exposure: 0.77,
    sky: { ...LIGHTS[0].sky, rise: 29, sky: 11, haze: 0.58, cover: 0.29, cirrus: 0.54, glow: 0.74 } },
  { ...LIGHTS[1], name: 'Snowfall', top: 0x99b6da, low: 0xb6c9df, ground: 0xb3c5d5, wet: 0.18, air: 1 / 12500 },
  { ...LIGHTS[2], ground: 0x99b0d1, wet: 0.12, air: 1 / 28000, lamps: 0.62 },
  { ...LIGHTS[3], name: 'Snowy night', ground: 0x839abe, wet: 0.13, air: 1 / 24500, lamps: 0.55, exposure: 1.48 },
];
const SUMMER: Light = { ...LIGHTS[0], name: 'Summer sun', sun: [47, 137], sunColour: 0xffebd2, sunPower: 12, air: 1 / 34000,
  sky: { ...LIGHTS[0].sky, rise: 47, haze: 0.75, glow: 0.72 } };
export const lightFor = (n: number, w?: { hasWinter: boolean; region: { snow: number } }) =>
  w?.region.snow ? WINTER[n] : w?.hasWinter && !n ? SUMMER : LIGHTS[n];

export class Sky {
  readonly dome: THREE.Mesh;
  /** Lights near things. The far scene has no shadow maps and gets its shadows from the map of heights. */ readonly sun: THREE.DirectionalLight;
  readonly farSun = new THREE.DirectionalLight(0xffffff, 3);
  readonly towards = new THREE.Vector3(0, 1, 0);
  private uniforms = { uSun: { value: new THREE.Vector3() }, uSunColour: { value: new THREE.Color() }, uDisc: { value: 0 }, uNight: world.night };
  /** The picture of the sky. */ readonly heaven: Heaven;
  private shade: Shade; private around: Surroundings; private lat = 47.6; private then = 0;
  light = LIGHTS[0];

  constructor(private renderer: THREE.WebGLRenderer, private near: THREE.Scene, private far: THREE.Scene) {
    const h = this.heaven = new Heaven(renderer); world.sky.value = h.mirror.texture;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...this.uniforms, uLxSky: world.sky, tNow: h.now, tNext: h.next, uMix: h.mix },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position * 1000., 1.); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uSunColour; uniform sampler2D tNow, tNext; uniform float uMix, uDisc, uNight; varying vec3 vDir; ${NOISE} ${DOME}
        void main(){
          // sky.a: how much of whatever stands behind the clouds is seen.
          vec3 d = normalize(vDir); float s = max(dot(d, uSun), 0.); vec2 at = lxDomeAt(d); vec4 sky = mix(textureLod(tNow, at, 0.), textureLod(tNext, at, 0.), uMix); vec3 c = sky.rgb; float veil = sky.a;
          // The sun itself is far too bright for any film, and the air around it shines. Clouds dim it. a: how far away from its middle, in degrees.
          if (uDisc > 0. && s > .9) { float a = degrees(acos(min(s, 1.))); c += uSunColour * uDisc * veil * (smoothstep(.42, .34, a) + .04 / (a * a + .5) * smoothstep(30., 5., a)); }
          // Stars are points, as small as the picture can show. Over a lit city there are few, most of them faint, and in the evening only the brightest are out.
          if (uNight > .8 && d.y > .02) {
            vec2 q = d.xz / (d.y + .35) * 60., g = floor(q), o = vec2(h21(g + 5.), h21(g + 11.)) * .7 + .15, w = max(fwidth(q), vec2(1e-4)), e = (fract(q) - o) / w; float big = pow(h21(g + 3.), 5.) * .6 + .02;
            c += step(.93, h21(g)) * exp(-dot(e, e) * 5.) * max(big - .3 * (1. - smoothstep(.8, 1., uNight)), 0.) * mix(vec3(1., .84, .66), vec3(.7, .84, 1.), h21(g + 7.)) * smoothstep(.02, .35, d.y) * veil;
          }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.shade = new Shade(renderer, near); this.sun = this.shade.lights[0]; this.around = new Surroundings(renderer);
    far.add(this.dome, this.farSun, this.farSun.target);
  }

  /** In the south the sun stands in the north, and near the equator it goes down in the west all year. */
  place(lat: number, light = this.light) {
    if (this.lat === lat && this.light === light) return;
    this.lat = lat; this.set(light);
  }
  set(l: Light) {
    this.light = l;
    const rad = Math.PI / 180, h = l.sun[0], turned = 270 + (l.sun[1] - 270) * Math.min(1, Math.abs(this.lat) / 38), b = this.lat < 0 ? 180 - turned : turned;
    this.towards.set(Math.sin(b * rad) * Math.cos(h * rad), Math.sin(h * rad), -Math.cos(b * rad) * Math.cos(h * rad));
    const u = this.uniforms, top = new THREE.Color(l.top), low = new THREE.Color(l.low), power = new THREE.Color(l.sunColour).multiplyScalar(l.sunPower);
    const seen = this.heaven.set(this.towards, power, l.sky, top, low);
    top.multiplyScalar(l.give); low.multiplyScalar(l.give);
    u.uSun.value.copy(this.towards); u.uSunColour.value.set(l.sunColour).multiplyScalar(Math.min(1, l.sunPower / 3));
    // Not to be seen through a closed cover of clouds or after sunset. At night it is the moon.
    const covered = l.sky.cover > 0.8, disc = covered ? 0 : l.night > 0.9 ? 160 : l.night > 0.5 ? 0 : 600;
    world.night.value = l.night; world.wet.value = l.wet;
    world.sun.value.copy(this.towards); world.sunColour.value.copy(u.uSunColour.value);
    for (const s of [this.sun, this.farSun]) { s.color.set(l.sunColour); s.intensity = l.sunPower; }
    this.farSun.position.copy(this.towards).multiplyScalar(1000);

    // What the ground throws back on average: half of it lies in the sun.
    const g = new THREE.Color(l.ground), back = (c: 'r' | 'g' | 'b') => (g[c] * (power[c] * this.towards.y * 0.5 + (top[c] + low[c]) * 1.57 * 0.7)) / Math.PI;
    lit.set(LIT.power, power.r, power.g, power.b, 1); lit.set(LIT.top, top.r, top.g, top.b); lit.set(LIT.low, low.r, low.g, low.b); lit.set(LIT.ground, back('r'), back('g'), back('b'));
    this.shade.aim(this.towards); lit.all[LIT.sun * 4 + 3] = l.soft; lit.all[LIT.lamps * 4 + 3] = (l.lamps ?? 1) * THREE.MathUtils.smoothstep(l.night, 0.3, 0.8);
    this.around.glow = covered ? 0.2 : 1.2; this.around.relight();

    this.near.fog = new THREE.FogExp2(0, l.air); this.far.fog = this.near.fog.clone();
    this.renderer.toneMappingExposure = l.exposure;

    u.uDisc.value = disc; this.floor.setRGB(back('r'), back('g'), back('b')); this.mirror(seen);
  }
  private floor = new THREE.Color();
  /** Haze takes on the colour of the sky, and shiny things mirror the sky as it is now, over plain ground. */
  private mirror(seen: { top: THREE.Color; low: THREE.Color }) {
    if (!(seen.low.g > 0)) { seen.top.set(this.light.top); seen.low.set(this.light.low); } // this browser does not let us read the picture
    world.top.value.copy(seen.top); world.low.value.copy(seen.low); this.near.fog!.color.copy(seen.low); this.far.fog!.color.copy(seen.low);
    const u = this.uniforms, disc = u.uDisc.value, pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), dome = this.dome.clone();
    s.add(dome, new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -40, 0), new THREE.MeshBasicMaterial({ color: this.floor })));
    const old = this.near.environment, keep = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping; u.uDisc.value = 0; // its mirror image comes from the light itself
    this.near.environment = pm.fromScene(s, 0.015, 0.1, 2000).texture;
    this.far.environment = this.near.environment;
    this.renderer.toneMapping = keep; u.uDisc.value = disc;
    old?.dispose();
    pm.dispose();
  }

  /** Once for each picture, before it is drawn: moves the shadows along with the rider and goes on working out the light around. */
  follow(p: THREE.Vector3, ahead: THREE.Vector3) {
    const now = world.time.value, dt = Math.min(0.1, Math.max(0, now - this.then));
    this.then = now;
    const seen = this.heaven.update(dt); if (seen) this.mirror(seen);
    this.shade.follow(p, ahead, town.version);
    this.around.update(p.x, p.z, p.y, dt);
  }
  /** For the helper pages: shadows on something of this size and nothing else. */
  frame(centre: THREE.Vector3, half: number) {
    this.shade.wide = [half, half * 1.5, half * 2]; this.shade.aim(this.towards);
    this.shade.follow(centre, new THREE.Vector3(), 0);
  }
  /** The shadow maps as they are now, the sharpest first: see Shade.maps. */
  shades() { return this.shade.maps(); }
}
