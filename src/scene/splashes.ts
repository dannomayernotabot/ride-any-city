import * as THREE from 'three';
import { phone } from '../machine';
import { WHEELS } from '../manner';
import type { Rider } from '../rider';
import { patch } from './materials';

const DROP = 0, SHEET = .5, FOAM = 1;
const N = phone ? 112 : 320, m = new THREE.Matrix4(), scale = new THREE.Vector3(), colour = new THREE.Color();
const eye = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/** Drops face the eye. The froth they leave behind lies flat on the water. */
function spray() {
  const g = new THREE.PlaneGeometry(2, 2);
  for (let i = 0; i < 4; i++) g.attributes.normal.setXYZ(i, 0, 1, 0);
  const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'splashes',
    ['varying vec2 corner;', /* glsl */ `
      corner = position.xy;
      if (instanceColor.g == .5) transformed = vec3(position.y + .6 * position.x, position.y, position.x);
      else transformed = vec3(position.x, 0., instanceColor.g > .75 ? -position.y : position.y);
    `],
    ['varying vec2 corner;', /* glsl */ `
      float sMetal = 0., sRough = .7, seed = vColor.b * 73., alpha;
      vec2 p = corner;
      if (vColor.g > .75) {
        float bend = vnoise(vec2(p.y * 5., seed)) - .5;
        vec2 q = vec2(p.x + bend * .55, p.y);
        float threads = vnoise(q * vec2(4., 5.) + seed) * .6 + vnoise(q * vec2(11., 18.) - seed) * .4;
        alpha = (1. - smoothstep(.05, .95, abs(q.x))) * (1. - smoothstep(.25, 1., abs(q.y))) * smoothstep(.32, .8, threads);
      } else if (vColor.g > .25) {
        float crest = vnoise(vec2(p.x * 6., seed)) + .35 * vnoise(p * 16. + seed);
        alpha = (1. - smoothstep(.12, .98, abs(p.x))) * (1. - smoothstep(crest - .5, crest, p.y)) * smoothstep(-1., -.58, p.y);
        alpha *= .3 + .9 * vnoise(p * vec2(11., 3.) + seed);
      } else {
        p.x *= 1.1 - .4 * p.y;
        alpha = (.82 + .18 * p.y) * (1. - smoothstep(.03, .9, dot(p, p)));
      }
      vec3 pale = mix(vec3(.34, .68, .78), vec3(.92, .97, 1.), vColor.g > .75 ? 1. : smoothstep(-.65, .5, p.y));
      diffuseColor = vec4(pale, alpha * vColor.r);
      vec3 sGlow = pale * mix(.6, .018, uNight);
    `, '']);
  mat.forceSinglePass = true; mat.defines = { ...mat.defines, SHEET: '' };
  const mesh = new THREE.InstancedMesh(g, mat, N);
  mesh.setColorAt(0, colour); mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = mesh.visible = false; mesh.count = 0; mesh.renderOrder = 6;
  return mesh;
}

export class Splashes {
  readonly mesh = spray();
  private drops = Array.from({ length: N }, () => ({ pos: new THREE.Vector3(), v: new THREE.Vector3(), level: 0, size: 0, seed: 0, kind: DROP, yaw: 0, age: 1 }));
  private next = 0; private due = 0; private wet = false;

  update(dt: number, r: Rider) {
    const speed = Math.abs(r.v), down = r.splash !== undefined;
    // Let the card prepare the first splash while still on the damp sand.
    if (!down && !this.mesh.count) { this.mesh.visible = r.washed; this.wet = false; return; }
    if (down && speed > .1) {
      const fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), kick = Math.sqrt(Math.min(1, speed / 6));
      const burst = !this.wet && !r.calm;
      this.due += (phone ? .35 : 1) * (r.calm ? .22 : 1) * (dt * Math.min(540, speed * 165) + (burst ? 130 * kick : 0));
      const front = r.submerged(WHEELS.front) > 0, rear = r.submerged(WHEELS.rear) > 0;
      while (this.due >= 1) {
        this.due--;
        // Take turns at both wheels and on both sides, even at low speed.
        const i = this.next, d = this.drops[i], side = i & 2 ? 1 : -1;
        this.next = (i + 1) % N;
        const far = rear && (!front || i % 2) ? WHEELS.rear : WHEELS.front, x = r.x - fx * far, z = r.z - fz * far;
        const sheet = !r.calm && i % 9 === 0, foam = !sheet && Math.random() < (r.calm ? .44 : burst ? .04 : .17);
        const force = kick * (sheet ? .83 + .17 * Math.random() : .44 + .56 * Math.random()) * (r.calm ? .4 : burst ? (sheet ? 1.15 : 1.6) : 1);
        d.seed = Math.random(); d.age = 0; d.kind = foam ? FOAM : sheet ? SHEET : DROP; d.level = r.water; d.yaw = r.yaw + (side < 0 ? Math.PI : 0);
        d.size = foam ? .04 + .055 * Math.random() : sheet ? .12 + .07 * force : .005 + .013 * Math.random();
        const along = r.v * (foam ? -.04 : .16 + Math.random() * .52), out = side * (foam ? .14 + .38 * Math.random() : force * (1.7 + 1.1 * Math.random()));
        d.pos.set(x - fz * side * .045, d.level + .04, z + fx * side * .045);
        d.v.set(fx * along - fz * out, foam ? 0 : force * (sheet ? 2.5 : 3.4), fz * along + fx * out);
      }
    }
    this.wet = down;
    r.camera.getWorldPosition(eye);
    let count = 0;
    for (let i = 0; i < N; i++) {
      const d = this.drops[i];
      if (d.age >= 1) continue;
      const foam = d.kind === FOAM, sheet = d.kind === SHEET;
      d.age += dt / (foam ? .72 : sheet ? .23 : 1);
      d.pos.addScaledVector(d.v, dt);
      if (!foam) d.v.y -= dt * 9.81;
      if (d.age >= 1 || d.pos.y < d.level) { d.age = 1; continue; }
      const size = d.size, h = d.pos.y - d.level;
      if (foam) m.makeRotationY(-d.yaw).scale(scale.set(size, 1, .18 + .19 * d.age));
      else if (sheet) m.makeRotationY(-d.yaw).scale(scale.set(h * 1.2, h, size));
      else {
        // Stretch along the flight of the drop, with its narrow side across the view.
        across.crossVectors(d.v, scale.subVectors(eye, d.pos)).setLength(size);
        m.makeBasis(across, up, scale.copy(d.v).multiplyScalar(.01 + size * .32));
      }
      this.mesh.setMatrixAt(count, m.setPosition(d.pos));
      this.mesh.setColorAt(count++, colour.setRGB((1 - d.age) * (foam ? .73 : sheet ? .65 : 1), d.kind, d.seed));
    }
    this.mesh.visible = count > 0; this.mesh.count = count;
    if (count) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }

  close() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
