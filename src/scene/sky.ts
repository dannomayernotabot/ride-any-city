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
  /** The same three for water and far mountains, where the glow of the town does not reach. */ apart?: [number, number, number];
  /** How many times that light, in red, green and blue, falls on whatever faces up. */ flat?: [number, number, number];
  /** Colour of the ground on average, for what it throws back where nothing better is known. */ ground: number;
  /** How fast things fade with distance, one over metres. */ air: number;
  night: number; wet: number; exposure: number; lamps?: number;
}

export const LIGHTS: Light[] = [
  { name: 'October afternoon', sun: [17, 234], sunColour: 0xffc184, sunPower: 19, soft: 0.009, top: 0x2f69b0, low: 0xc6cfd6, give: 1.3, ground: 0x77736c, air: 1 / 14000, night: 0, wet: 0.35, exposure: 0.74,
    sky: { rise: 17, sky: 13, haze: 1, pale: 0.03, cover: 0.38, thick: 1100, dense: 0.016, soft: 0.2, cirrus: 0.45, glow: 0.5, town: 0 } },
  // The clouds over a town hang in the glow of its lamps, and that is what falls on its walls. Blue light from a sky that is not blue looks like paint.
  // A road in the same light would look like mud, and its edge be lost where no lamp stands. So the ground gets half the tint and a little more light.
  { name: 'Wet night', sun: [38, 205], sunColour: 0x9db7e8, sunPower: 0.1, soft: 0.02, top: 0x2b2726, low: 0x342c25, give: 2, apart: [0x060b18, 0x26304a, 3.2], flat: [1.16, 1.31, 1.47], ground: 0x2c2d33, air: 1 / 9000, night: 1, wet: 1, exposure: 1.7,
    sky: { rise: 38, sky: 0.16, haze: 1.2, pale: 0.1, cover: 0.5, thick: 900, dense: 0.014, soft: 0.25, cirrus: 0.3, glow: 1, town: 0.045 } },
];

// Light across the slope instead of into the rider's eyes. Clear mountain air
// keeps the cuts through the trees legible from the other side of the valley.
const WINTER: Light[] = [
  { ...LIGHTS[0], name: 'Winter sun', sun: [29, 125], sunColour: 0xffe6c5, sunPower: 10.5, top: 0x518ad7, low: 0xb5cdef, give: 1.12,
    ground: 0xbacfe8, air: 1 / 48000, wet: 0.06, exposure: 0.77,
    sky: { ...LIGHTS[0].sky, rise: 29, sky: 11, haze: 0.58, cover: 0.29, cirrus: 0.54, glow: 0.74 } },
  // White ground shows every tint of the sky. A greyer and weaker sky leaves the colour to lamps, windows and headlights, on snow, river banks and roofs alike.
  { ...LIGHTS[1], name: 'Snowy night', top: 0x04050d, low: 0x20242d, give: 3.2, apart: undefined, flat: undefined, ground: 0x9aa0bc, wet: 0.13, air: 1 / 24500, lamps: 0.7, exposure: 1.48 },
];
const SUMMER: Light = { ...LIGHTS[0], name: 'Summer sun', sun: [47, 137], sunColour: 0xffebd2, sunPower: 12, air: 1 / 34000,
  sky: { ...LIGHTS[0].sky, rise: 47, haze: 0.75, glow: 0.72 } };
/** Under a storm. Hardly any sun comes through, so all the light falls evenly out of a low grey ceiling, and the far end of the street is lost in the rain. */
const STORMS: Light[] = [
  { ...LIGHTS[0], name: 'Rainy afternoon', sun: [38, 234], sunColour: 0xdfe6ee, sunPower: 2.2, soft: 0.03, top: 0x7d8792, low: 0xa9b0b6, give: 2.4, ground: 0x5d6063, air: 1 / 3000, wet: 1, exposure: 1.25,
    sky: { rise: 38, sky: 6, haze: 2.2, pale: 0.5, cover: 0.97, thick: 1900, dense: 0.02, soft: 0.9, cirrus: 0, glow: 0.35, town: 0 } },
  { ...LIGHTS[1], name: 'Rainy night', air: 1 / 4000, sky: { ...LIGHTS[1].sky, cover: 0.97, soft: 0.8 } },
];
/** A light has a number: 0 for the day, 1 for the night, and 2 more when it rains. */
export const rains = (n: number) => n > 1;
/** In which order they follow each other. Where snow lies it does not rain. */
export const skiesOf = (w?: { region: { snow: number } }) => (w?.region.snow ? [0, 1] : [0, 2, 1, 3]);
export const lightFor = (n: number, w?: { hasWinter: boolean; region: { snow: number } }) =>
  w?.region.snow ? WINTER[n % 2] : rains(n) ? STORMS[n - 2] : w?.hasWinter && !n ? SUMMER : LIGHTS[n];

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
          if (uDisc > 0. && s > .9) { float a = degrees(acos(min(s, 1.))); c += uSunColour * uDisc * veil * ((1. - smoothstep(.34, .42, a)) + .04 / (a * a + .5) * (1. - smoothstep(5., 30., a))); }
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
    this.pm = new THREE.PMREMGenerator(renderer);
    this.reflection.add(this.dome.clone(), this.ground);
    // The reflections need three more shaders. Ask for them together with the sky, before drawing even one face of the cube.
    const draw = renderer.render;
    renderer.render = (scene, camera) => { renderer.compile(scene, camera); };
    try { this.pm.fromScene(this.reflection, .015, .1, 2000).dispose(); } finally { renderer.render = draw; }
  }

  /** In the south the sun stands in the north, and near the equator it goes down in the west all year. */
  place(lat: number, light = this.light) {
    if (this.lat === lat && this.light === light && this.near.environment) return;
    this.lat = lat; this.set(light);
  }
  set(l: Light) {
    this.light = l;
    const rad = Math.PI / 180, h = l.sun[0], turned = 270 + (l.sun[1] - 270) * Math.min(1, Math.abs(this.lat) / 38), b = this.lat < 0 ? 180 - turned : turned;
    this.towards.set(Math.sin(b * rad) * Math.cos(h * rad), Math.sin(h * rad), -Math.cos(b * rad) * Math.cos(h * rad));
    const u = this.uniforms, top = new THREE.Color(l.top), low = new THREE.Color(l.low), power = new THREE.Color(l.sunColour).multiplyScalar(l.sunPower);
    const seen = this.heaven.set(this.towards, power, l.sky, top, low, !!this.near.environment);
    top.multiplyScalar(l.give); low.multiplyScalar(l.give);
    u.uSun.value.copy(this.towards); u.uSunColour.value.set(l.sunColour).multiplyScalar(Math.min(1, l.sunPower / 3));
    // At night it is the moon.
    const disc = l.night > 0.5 ? 160 : 600;
    world.night.value = l.night; world.wet.value = l.wet; world.rain.value = l.wet > 0.9 ? 1 : 0;
    world.sun.value.copy(this.towards); world.sunColour.value.copy(u.uSunColour.value);
    for (const s of [this.sun, this.farSun]) { s.color.set(l.sunColour); s.intensity = l.sunPower; }
    this.farSun.position.copy(this.towards).multiplyScalar(1000);

    // What the ground throws back on average: half of it lies in the sun.
    const g = new THREE.Color(l.ground), back = (c: 'r' | 'g' | 'b') => (g[c] * (power[c] * this.towards.y * 0.5 + (top[c] + low[c]) * 1.57 * 0.7)) / Math.PI;
    lit.set(LIT.power, power.r, power.g, power.b, 1); lit.set(LIT.top, top.r, top.g, top.b); lit.set(LIT.low, low.r, low.g, low.b); lit.set(LIT.ground, back('r'), back('g'), back('b'));
    // How many times the light of the sky in town that is, under an open sky as in lxSkyOf.
    const open = ([t, w, k]: number[]) => new THREE.Color(t).lerp(new THREE.Color(w), 0.6).multiplyScalar(k), here = open([l.top, l.low, l.give]), away = l.apart ? open(l.apart) : here, up = l.flat ?? [1, 1, 1]; lit.set(LIT.flat, up[0], up[1], up[2]); lit.set(LIT.apart, away.r / here.r / up[0], away.g / here.g / up[1], away.b / here.b / up[2]);
    this.shade.aim(this.towards); lit.all[LIT.sun * 4 + 3] = l.soft; lit.all[LIT.lamps * 4 + 3] = (l.lamps ?? 1) * THREE.MathUtils.smoothstep(l.night, 0.3, 0.8);
    this.around.glow = 1.2; this.around.relight();

    this.near.fog = new THREE.FogExp2(0, l.air); this.far.fog = this.near.fog.clone();
    this.renderer.toneMappingExposure = l.exposure;

    u.uDisc.value = disc; this.floor.setRGB(back('r'), back('g'), back('b')); this.mirror(seen);
  }
  private reflection = new THREE.Scene();
  private ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -40, 0), new THREE.MeshBasicMaterial());
  private floor = this.ground.material.color;
  private pm: THREE.PMREMGenerator;
  /** Wait for the two rows of sky before drawing the first picture in a new light. */ measuring = false;
  /** Haze takes on the colour of the sky, and shiny things mirror the sky as it is now, over plain ground. */
  private mirror(seen: Promise<[THREE.Color, THREE.Color]>) {
    // Use the colours of this time of day until the card has finished measuring the clouds.
    const tint = (top: THREE.Color, low: THREE.Color) => {
      world.top.value.copy(top); world.low.value.copy(low); this.near.fog!.color.copy(low); this.far.fog!.color.copy(low);
    };
    tint(new THREE.Color(this.light.top), new THREE.Color(this.light.low));
    const u = this.uniforms, disc = u.uDisc.value;
    const old = this.near.environment, keep = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping; u.uDisc.value = 0; // its mirror image comes from the light itself
    this.near.environment = this.pm.fromScene(this.reflection, 0.015, 0.1, 2000).texture;
    const sky = this.far.environment = this.near.environment;
    this.measuring = true;
    void seen.then(([top, low]) => { if (this.near.environment === sky && low.g > 0) tint(top, low); }, () => {}).finally(() => {
      if (this.near.environment === sky) this.measuring = false;
    });
    this.renderer.toneMapping = keep; u.uDisc.value = disc;
    old?.renderTarget?.dispose();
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
