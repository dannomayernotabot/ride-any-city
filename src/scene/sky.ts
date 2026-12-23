import * as THREE from 'three';
import { NOISE, world } from './materials';

export interface Light {
  name: string;
  /** Height of the sun above the horizon and its compass bearing, in degrees. */ sun: [number, number];
  sunColour: number; sunPower: number;
  /** Colour of the sky overhead and at the horizon. */ top: number; low: number;
  /** Light from the sky, which is all that shade gets, and light thrown back by the ground. */ shade: number; ground: number; fill: number;
  /** How fast things fade with distance, one over metres. */ air: number;
  cloud: number; night: number; wet: number; exposure: number;
}

export const LIGHTS: Light[] = [
  { name: 'Morning', sun: [31, 118], sunColour: 0xffe2b8, sunPower: 5.2, top: 0x2465bd, low: 0xc9deec, shade: 0xd6d8d8, ground: 0xa39a8a, fill: 1.75, air: 1 / 62000, cloud: 0.44, night: 0, wet: 0, exposure: 1.28 },
  { name: 'Golden hour', sun: [10, 247], sunColour: 0xff9a48, sunPower: 6.4, top: 0x34609f, low: 0xf6cfa4, shade: 0xb9bbca, ground: 0xa08a72, fill: 1.8, air: 1 / 48000, cloud: 0.46, night: 0.28, wet: 0, exposure: 1.3 },
  { name: 'Drizzle', sun: [40, 170], sunColour: 0xdfe6ea, sunPower: 0.7, top: 0x84919b, low: 0xb7c0c5, shade: 0xc2cace, ground: 0x7e8180, fill: 1.9, air: 1 / 5200, cloud: 1, night: 0.22, wet: 1, exposure: 1.25 },
  { name: 'Night', sun: [38, 205], sunColour: 0x9db7e8, sunPower: 0.42, top: 0x060b18, low: 0x26304a, shade: 0x35425f, ground: 0x23252d, fill: 1, air: 1 / 30000, cloud: 0.4, night: 1, wet: 0.25, exposure: 1.5 },
];

export class Sky {
  readonly dome: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  readonly farSun = new THREE.DirectionalLight(0xffffff, 3);
  readonly farFill = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  readonly towards = new THREE.Vector3(0, 1, 0);
  private uniforms = { uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunColour: { value: new THREE.Color() }, uCloud: { value: 0.4 }, uTime: world.time, uNight: world.night };
  light = LIGHTS[0];

  constructor(private renderer: THREE.WebGLRenderer, private near: THREE.Scene, private far: THREE.Scene) {
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position * 1000., 1.); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uLow, uSun, uSunColour; uniform float uCloud, uTime, uNight; varying vec3 vDir; ${NOISE}
        void main(){
          vec3 d = normalize(vDir); float up = max(d.y, 0.), s = max(dot(d, uSun), 0.);
          vec3 c = mix(uLow, uTop, 1. - pow(1. - up, 3.2));
          c += uSunColour * (pow(s, 6.) * .13 + pow(s, 60.) * .3 + smoothstep(.99985, .99993, s) * 12.) * (1. - .97 * step(.9, uCloud)) * mix(1., .35, uNight);
          if (d.y > .015) {
            vec2 p = d.xz / (d.y + .12) * 1.35 + uTime * .003; float n = fbm(p + fbm(p * 1.8) * .6), thick = smoothstep(1. - uCloud, 1.32 - uCloud, n + .18);
            float edge = smoothstep(1. - uCloud, 1.32 - uCloud, fbm(p + uSun.xz * .12 + fbm(p * 1.8) * .6) + .18);
            vec3 lit = mix(uLow * 1.05 + uSunColour * .22, uLow * .62 + uTop * .16, edge * .8);
            c = mix(c, lit, thick * .9 * smoothstep(.015, .2, d.y));
          }
          if (uNight > .8 && d.y > .02) { vec2 g = floor(d.xz / (d.y + .3) * 260.); c += step(.9975, h21(g)) * vec3(.7,.8,1.) * h21(g + 3.) * smoothstep(.02,.3,d.y); }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    far.add(this.dome, this.farSun, this.farSun.target, this.farFill);
    near.add(this.sun, this.sun.target, this.fill);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    Object.assign(this.sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 1, far: 700 });
  }

  set(l: Light) {
    this.light = l;
    const rad = Math.PI / 180, [h, b] = l.sun;
    this.towards.set(Math.sin(b * rad) * Math.cos(h * rad), Math.sin(h * rad), -Math.cos(b * rad) * Math.cos(h * rad));
    const u = this.uniforms, low = new THREE.Color(l.low);
    u.uTop.value.set(l.top); u.uLow.value.copy(low); u.uSun.value.copy(this.towards); u.uSunColour.value.set(l.sunColour).multiplyScalar(Math.min(1, l.sunPower / 3)); u.uCloud.value = l.cloud;
    world.night.value = l.night; world.wet.value = l.wet;
    world.sun.value.copy(this.towards); world.top.value.copy(u.uTop.value); world.low.value.copy(low); world.sunColour.value.copy(u.uSunColour.value);
    for (const s of [this.sun, this.farSun]) { s.color.set(l.sunColour); s.intensity = l.sunPower; }
    for (const s of [this.fill, this.farFill]) { s.color.set(l.shade); s.groundColor.set(l.ground); s.intensity = l.fill; }
    this.farSun.position.copy(this.towards).multiplyScalar(1000);
    this.near.fog = new THREE.FogExp2(low.getHex(), l.air);
    this.far.fog = new THREE.FogExp2(low.getHex(), l.air);
    this.renderer.toneMappingExposure = l.exposure;

    const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), dome = this.dome.clone();
    s.add(dome, new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -40, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.ground).multiplyScalar(0.5) })));
    const old = this.near.environment, keep = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.near.environment = pm.fromScene(s, 0.015, 0.1, 2000).texture;
    this.far.environment = this.near.environment;
    this.far.environmentIntensity = this.near.environmentIntensity = l.night > 0.8 ? 0.6 : 0.75;
    this.renderer.toneMapping = keep;
    old?.dispose();
    pm.dispose();
  }

  /** Keeps the one sharp shadow around the rider, moved in whole steps so that edges don't crawl. */
  follow(p: THREE.Vector3, ahead: THREE.Vector3) {
    const step = (SPAN * 2) / 2048, c = p.clone().addScaledVector(ahead, SPAN * 0.62);
    const right = new THREE.Vector3(0, 1, 0).cross(this.towards).normalize(), up = this.towards.clone().cross(right);
    const a = Math.round(c.dot(right) / step) * step, b = Math.round(c.dot(up) / step) * step, d = c.dot(this.towards);
    c.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(this.towards, d);
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(this.towards, 350);
  }
}
const SPAN = 85;
