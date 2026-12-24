import * as THREE from 'three';
import { Surroundings, town } from './around';
import { LIT, lit } from './light';
import { NOISE, world } from './materials';
import { Shade } from './shade';

export interface Light {
  name: string;
  /** Height of the sun above the horizon and its compass bearing in Seattle, in degrees. Sky.place turns it for other towns. */ sun: [number, number];
  /** The power is what arrives on a thing that faces the sun. */ sunColour: number; sunPower: number;
  /** How much wider the soft edge of a shadow gets with each metre between a thing and its shadow. */ soft: number;
  /** Colour of the sky overhead and at the horizon. Shade gets its light from there. */ top: number; low: number;
  /** How bright the sky looks, compared with these colours, and how much light it gives. */ shine: number; give: number;
  /** Colour of the ground on average, for what it throws back where nothing better is known. */ ground: number;
  /** How fast things fade with distance, one over metres. */ air: number;
  cloud: number; night: number; wet: number; exposure: number;
}

export const LIGHTS: Light[] = [
  { name: 'October afternoon', sun: [17, 234], sunColour: 0xffc184, sunPower: 19, soft: 0.009, top: 0x2f69b0, low: 0xc6cfd6, shine: 1.5, give: 1.3, ground: 0x77736c, air: 1 / 14000, cloud: 0.42, night: 0, wet: 0.35, exposure: 0.74 },
  { name: 'Silver overcast', sun: [38, 190], sunColour: 0xe6ecf0, sunPower: 0.7, soft: 0.09, top: 0xaab4bc, low: 0xc3cacf, shine: 1, give: 1.35, ground: 0x6f7072, air: 1 / 6000, cloud: 1, night: 0.12, wet: 0.55, exposure: 1.1 },
  { name: 'Blue hour', sun: [9, 250], sunColour: 0xff9d70, sunPower: 0.3, soft: 0.06, top: 0x1b3768, low: 0x7183a6, shine: 1.2, give: 1.2, ground: 0x4e5058, air: 1 / 12000, cloud: 0.5, night: 0.82, wet: 0.4, exposure: 1.7 },
  { name: 'Wet night', sun: [38, 205], sunColour: 0x9db7e8, sunPower: 0.1, soft: 0.02, top: 0x060b18, low: 0x26304a, shine: 1, give: 1.3, ground: 0x2c2d33, air: 1 / 9000, cloud: 0.6, night: 1, wet: 1, exposure: 1.7 },
];

export class Sky {
  readonly dome: THREE.Mesh;
  /** Lights near things. The far scene has no shadow maps and gets its shadows from the map of heights. */ readonly sun: THREE.DirectionalLight;
  readonly farSun = new THREE.DirectionalLight(0xffffff, 3);
  readonly towards = new THREE.Vector3(0, 1, 0);
  private uniforms = { uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunColour: { value: new THREE.Color() }, uCloud: { value: 0.4 }, uDisc: { value: 0 }, uTime: world.time, uNight: world.night };
  private shade: Shade; private around: Surroundings; private lat = 47.6; private then = 0;
  light = LIGHTS[0];

  constructor(private renderer: THREE.WebGLRenderer, private near: THREE.Scene, private far: THREE.Scene) {
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position * 1000., 1.); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uLow, uSun, uSunColour; uniform float uCloud, uDisc, uTime, uNight; varying vec3 vDir; ${NOISE}
        void main(){
          vec3 d = normalize(vDir); float up = max(d.y, 0.), s = max(dot(d, uSun), 0.);
          vec3 c = mix(uLow, uTop, 1. - pow(1. - up, 3.2));
          c += uSunColour * (pow(s, 6.) * .13 + pow(s, 60.) * .3) * (1. - .97 * step(.9, uCloud)) * mix(1., .35, uNight); float veil = 1.;
          if (d.y > .015) {
            vec2 p = d.xz / (d.y + .12) * 1.35 + uTime * .003; float n = fbm(p + fbm(p * 1.8) * .6), thick = smoothstep(1. - uCloud, 1.32 - uCloud, n + .18);
            float edge = smoothstep(1. - uCloud, 1.32 - uCloud, fbm(p + uSun.xz * .12 + fbm(p * 1.8) * .6) + .18);
            vec3 lit = mix(uLow * 1.05 + uSunColour * .22, uLow * .62 + uTop * .16, edge * .8);
            float over = thick * .9 * smoothstep(.015, .2, d.y); c = mix(c, lit, over); veil = mix(.3, 1., (1. - over) * (1. - over));
          }
          // The sun itself is far too bright for any film, and the air around it shines. Clouds dim it. a: how far away from its middle, in degrees.
          if (uDisc > 0. && s > .9) { float a = degrees(acos(min(s, 1.))); c += uSunColour * uDisc * veil * (smoothstep(.42, .34, a) + .04 / (a * a + .5) * smoothstep(30., 5., a)); }
          if (uNight > .8 && d.y > .02) { vec2 g = floor(d.xz / (d.y + .3) * 260.); c += step(.9975, h21(g)) * vec3(.7,.8,1.) * h21(g + 3.) * smoothstep(.02,.3,d.y); }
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
  place(lat: number) {
    if (this.lat === lat) return;
    this.lat = lat; this.set(this.light);
  }
  set(l: Light) {
    this.light = l;
    const rad = Math.PI / 180, h = l.sun[0], turned = 270 + (l.sun[1] - 270) * Math.min(1, Math.abs(this.lat) / 38), b = this.lat < 0 ? 180 - turned : turned;
    this.towards.set(Math.sin(b * rad) * Math.cos(h * rad), Math.sin(h * rad), -Math.cos(b * rad) * Math.cos(h * rad));
    const u = this.uniforms, top = new THREE.Color(l.top), low = new THREE.Color(l.low), power = new THREE.Color(l.sunColour).multiplyScalar(l.sunPower);
    const high = top.clone().multiplyScalar(l.shine), rim = low.clone().multiplyScalar(l.shine);
    top.multiplyScalar(l.give); low.multiplyScalar(l.give);
    u.uTop.value.copy(high); u.uLow.value.copy(rim); u.uSun.value.copy(this.towards); u.uSunColour.value.set(l.sunColour).multiplyScalar(Math.min(1, l.sunPower / 3)); u.uCloud.value = l.cloud;
    // Not to be seen through a closed cover of clouds or after sunset. At night it is the moon.
    const disc = l.cloud > 0.9 ? 0 : l.night > 0.9 ? 160 : l.night > 0.5 ? 0 : 600;
    world.night.value = l.night; world.wet.value = l.wet;
    world.sun.value.copy(this.towards); world.top.value.copy(high); world.low.value.copy(rim); world.sunColour.value.copy(u.uSunColour.value);
    for (const s of [this.sun, this.farSun]) { s.color.set(l.sunColour); s.intensity = l.sunPower; }
    this.farSun.position.copy(this.towards).multiplyScalar(1000);

    // What the ground throws back on average: half of it lies in the sun.
    const g = new THREE.Color(l.ground), back = (c: 'r' | 'g' | 'b') => (g[c] * (power[c] * this.towards.y * 0.5 + (top[c] + low[c]) * 1.57 * 0.7)) / Math.PI;
    lit.set(LIT.power, power.r, power.g, power.b, 1); lit.set(LIT.top, top.r, top.g, top.b); lit.set(LIT.low, low.r, low.g, low.b); lit.set(LIT.ground, back('r'), back('g'), back('b'));
    this.shade.aim(this.towards); lit.all[LIT.sun * 4 + 3] = l.soft;
    this.around.glow = l.cloud > 0.9 ? 0.2 : 1.2; this.around.relight();

    this.near.fog = new THREE.FogExp2(0, l.air); this.near.fog.color.copy(rim);
    this.far.fog = this.near.fog.clone();
    this.renderer.toneMappingExposure = l.exposure;

    const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), dome = this.dome.clone();
    s.add(dome, new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -40, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(back('r'), back('g'), back('b')) })));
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
