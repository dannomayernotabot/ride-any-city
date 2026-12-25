import * as THREE from 'three';
import { Many } from './many';
import { world as shared } from './materials';

/** What a vehicle leaves on and over the road: the light of its lamps at night, and spray behind the wheels when it is wet. */
export class Wake {
  readonly group = new THREE.Group(); private lights: Many; private spray: Many;
  constructor(max = 90) {
    const u = { uNight: shared.night, uWet: shared.wet, uTime: shared.time, uLow: shared.low };
    // Light only adds to what is there, so these lie on the road like a second layer of paint. go: how wide, how long, and 1 for white or 0 for red.
    const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -60, uniforms: u,
      vertexShader: 'attribute vec3 go; varying vec3 q; void main() { q = vec3(position.x * 2., position.z, go.z); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x * go.x, .05, -position.z * go.y, 1.); }',
      fragmentShader: /* glsl */ `varying vec3 q; uniform float uNight, uWet; void main() {
        // Two lamps, each with a cone that widens and fades. On a wet road the light runs on in streaks.
        float z = q.y, a = 0.; for (int i = 0; i < 2; i++) { float x = q.x - (i == 0 ? -.3 : .3) * (1. - z * .4), w = mix(.13, .62, z); a += exp(-x * x / (w * w)); }
        float far_ = q.z > .5 ? smoothstep(0., .16, z) * pow(1. - z, 1.7) * 1.15 : pow(1. - z, 2.6) * .8; gl_FragColor = vec4(mix(vec3(1., .05, .02), vec3(1., .9, .72), q.z) * a * far_ * (1. - smoothstep(.72, 1., abs(q.x))) * uNight * mix(.3, .2, uWet), 1.); }` });
    const mist = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
      vertexShader: 'attribute vec3 go; varying vec3 q; void main() { q = vec3(uv, go.z); vec4 p = modelViewMatrix * instanceMatrix * vec4(0., go.y * .5 - .05, 0., 1.); gl_Position = projectionMatrix * (p + vec4(position.x * go.x, position.y * go.y, 0., 0.)); }',
      fragmentShader: /* glsl */ `varying vec3 q; uniform vec3 uLow; uniform float uTime;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main() { vec2 p = q.xy - vec2(.5, .3); float a = (1. - smoothstep(.05, .5, length(p * vec2(1., q.y > .3 ? .85 : 1.7)))), k = n(q.xy * 5. + vec2(0., -uTime * 5.) + q.z * 37.) * .6 + n(q.xy * 13. + vec2(0., -uTime * 9.) + q.z * 11.) * .4; gl_FragColor = vec4(uLow * .95 + .02, a * smoothstep(.2, .85, k) * fract(q.z) * .75); }` });
    this.lights = new Many(new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, 0.5), beam, max * 2, false, false, 'go'); this.spray = new Many(new THREE.PlaneGeometry(1, 1), mist, max * 3, false, false, 'go');
    this.lights.mesh.renderOrder = 2; this.spray.mesh.renderOrder = 3; this.group.add(this.lights.mesh, this.spray.mesh);
  }
  begin() { this.lights.n = this.spray.n = 0; }
  /** x, z: the middle of the nose. */
  front(x: number, y: number, z: number, yaw: number, pitch: number, wide: number) { const l = this.lights; if (shared.night.value > 0.25 && !l.full) l.own!.setXYZ(l.add(x, y, z, yaw, pitch), wide * 2, 11, 1); }
  /** x, z: the middle of the tail. id tells one cloud from the other. */
  back(x: number, y: number, z: number, yaw: number, pitch: number, wide: number, v: number, brake: number, id: number) {
    const l = this.lights, m = this.spray, s = Math.sin(yaw), c = -Math.cos(yaw); if (shared.night.value > 0.25 && !l.full) l.own!.setXYZ(l.add(x, y, z, yaw + Math.PI, -pitch), wide * 1.3, 1.6 + brake * 2.4, 0);
    if (shared.wet.value < 0.6 || v < 3.5) return;
    const k = Math.min(1, (v - 3.5) / 9) * shared.wet.value; for (const [b, w, e] of [[0.35, 1, 0], [1.6, 1.5, 3], [3.2, 2, 6]]) if (!m.full) m.own!.setXYZ(m.add(x - s * b, y, z - c * b, 0), wide * (0.75 + w * 0.35), (0.5 + 0.35 * w) * (0.6 + 0.6 * k), Math.floor(id * 7 + e) + (0.95 * k) / w);
  }
  /** By day one beam without any size stays in the scene. It covers no point of the picture, but its program is ready when night falls. */
  done() { const l = this.lights; if (!l.n) l.own!.setXYZ(l.add(0, 0, 0, 0), 0, 0, 0); l.done(); this.spray.done(); }
  close() { this.group.removeFromParent(); for (const m of [this.lights, this.spray]) { m.mesh.geometry.dispose(); (m.mesh.material as THREE.Material).dispose(); m.mesh.dispose(); } }
}
