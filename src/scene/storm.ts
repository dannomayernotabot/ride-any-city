import * as THREE from 'three';
import { clamp } from '../shared/geo';
import { back, moving } from './film/marks';
import { world } from './materials';

/** Seconds until a storm rains its hardest, until it stops again, and until streets are soaked and dry. */
const SWELL = 5, EASE = 4, SOAK = 28, DRY = 75;
const DELAY = 3, FILL = 20, DRAIN = 26;

/** A storm that somebody has chosen: how hard it rains, and how much water lies in the streets by now. */
export class Storm {
  on = false; /** From 0 to 1. */ rain = 0; private soaked = 0;
  private runoff = 0;
  /** The first few seconds of rain have yet to reach the kerb. */
  get flow() { return Math.max(0, this.runoff - DELAY) / FILL; }
  /** base: how wet the streets are at this time of day without a storm. Returns how wet they are now. */
  update(dt: number, base: number) {
    this.rain = clamp(this.rain + (this.on ? dt / SWELL : -dt / EASE), 0, 1);
    this.runoff = clamp(this.runoff + (this.on ? dt : -dt * FILL / DRAIN), 0, DELAY + FILL);
    this.soaked = clamp(this.soaked + (this.on ? (this.rain * dt) / SOAK : this.rain ? 0 : -dt / DRY), base, 1);
    return this.soaked;
  }
  /** In another town it has rained for a while already, or not at all. */
  settle() { this.rain = this.soaked = this.on ? 1 : 0; this.runoff = this.on ? DELAY + FILL : 0; }
}

/** Metres in which the drops go round and round: those close by, and the longer curtain behind them. */
const NEAR = 'vec3(14., 11., 14.)', WIDE = 'vec3(54., 30., 54.)';
/** Falling drops around the camera. Each is a streak as long as a film would see it, so it also leans against the way one rides. */
export class Downpour {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private was = new THREE.Vector3(NaN, 0, 0); private go = new THREE.Vector3(); private open = 1;
  constructor(private most: number) {
    const g = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(most * 4).map(() => Math.random());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = 0;
    const m = moving(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...back, uTime: world.time, uWas: world.was, uLow: world.low, uTop: world.top, uNight: world.night, uGo: { value: this.go } },
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        attribute vec4 seed; uniform float uTime, uWas; uniform vec3 uGo; varying float vSide, vMuch;
        void main() {
          vec3 room = seed.w < .45 ? ${NEAR} : ${WIDE}, fall = vec3(1.3, -8.2 - 2.4 * fract(seed.w * 17.), .7);
          vec3 off = mod(seed.xyz * room + fall * uTime - cameraPosition, room) - room * .5, seen = fall - uGo;
          // No thinner than a point of the picture. What is thinner in truth grows pale instead.
          float away = length(off), wide = max(.0026, away * .0008);
          vec3 aside = cross(seen, off); aside /= max(length(aside), 1e-4);
          vec3 p = cameraPosition + off + seen * .03 * position.y + aside * wide * position.x, edge = abs(off) / room;
          vec3 moved_ = fall * (uTime - uWas); vec4 mvPosition = viewMatrix * vec4(p, 1.);
          vSide = position.x; vMuch = .0026 / wide * smoothstep(.5, 1.6, away) * (1. - smoothstep(.36, .5, max(edge.x, max(edge.y, edge.z)))) + step(.45, seed.w) * .1 * smoothstep(5., 12., away) * (1. - smoothstep(.36, .5, max(edge.x, edge.z)));
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        varying float vSide, vMuch; uniform vec3 uLow, uTop; uniform float uNight;
        void main() {
          // A drop shows the bright sky upside down.
          gl_FragColor = vec4(mix(uLow, uTop, .3) * mix(1.5, 2.2, uNight), min(vMuch * 1.5, .62) * (1. - vSide * vSide * .6));
          #include <fog_fragment>
        }`,
    }));
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
  }
  /** much: how hard it rains. covered: something keeps the rain off here. */
  update(dt: number, eye: THREE.Vector3, much: number, covered: boolean) {
    this.open = clamp(this.open + (covered ? -dt : dt) * 3, 0, 1);
    // Not after a jump to another street.
    if (dt > 0) { this.go.subVectors(eye, this.was).divideScalar(dt); if (!(this.go.length() < 60)) this.go.set(0, 0, 0); }
    this.was.copy(eye);
    const n = Math.round(this.most * much * this.open); this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
  }
  close() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
