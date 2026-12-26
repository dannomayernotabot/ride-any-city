import * as THREE from 'three';
import { phone } from '../machine';
import { WHEELS } from '../manner';
import type { Rider } from '../rider';
import { patch } from './materials';

const N = phone ? 80 : 200, m = new THREE.Matrix4(), colour = new THREE.Color();

/** Drops face the eye. The froth they leave behind lies flat on the water. */
function spray() {
  const g = new THREE.PlaneGeometry(2, 2);
  for (let i = 0; i < 4; i++) g.attributes.normal.setXYZ(i, 0, 1, 0);
  const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }), 'splashes',
    ['varying vec2 corner;', 'corner = position.xy; transformed = instanceColor.g > .5 ? vec3(position.x, 0., -position.y) : transpose(mat3(viewMatrix)) * position;'],
    ['varying vec2 corner;', /* glsl */ `
      float sMetal = 0., sRough = .7;
      vec2 p = corner;
      if (vColor.g < .5) p.x = (p.x + (vColor.b - .5) * p.y) * (1.3 + .4 * p.y);
      float edge = dot(p, p);
      float lace = vnoise(corner * 6. + vColor.b * 73.);
      float alpha = vColor.g > .5 ? smoothstep(.3, .82, lace) * (1. - smoothstep(.08, 1., edge)) : (.56 + .44 * p.y) * (1. - smoothstep(.04, .85, edge));
      vec3 pale = mix(vec3(.24, .62, .76), vec3(.8, .94, 1.), vColor.g > .5 ? .8 : smoothstep(-.2, .55, p.y));
      diffuseColor = vec4(pale, alpha * vColor.r);
      vec3 sGlow = pale * mix(.6, .018, uNight);
    `, '']);
  const mesh = new THREE.InstancedMesh(g, mat, N);
  mesh.setColorAt(0, colour); mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = mesh.visible = false; mesh.count = 0; mesh.renderOrder = 6;
  return mesh;
}

export class Splashes {
  readonly mesh = spray();
  private drops = Array.from({ length: N }, () => ({ pos: new THREE.Vector3(), v: new THREE.Vector3(), level: 0, size: 0, seed: 0, foam: false, age: 1 }));
  private next = 0; private due = 0; private wet = false;

  update(dt: number, r: Rider) {
    const speed = Math.abs(r.v), down = r.splash !== undefined && !r.calm;
    // Let the card prepare the first splash while still on the damp sand.
    if (!down && !this.mesh.count) { this.mesh.visible = r.washed && !r.calm; this.wet = false; return; }
    if (down && speed > .1) {
      const fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), kick = Math.min(1, speed / 7);
      this.due += (phone ? .4 : 1) * (dt * Math.min(360, speed * 78) + (this.wet ? 0 : 64 * kick));
      const front = r.submerged(WHEELS.front) > 0, rear = r.submerged(WHEELS.rear) > 0;
      while (this.due >= 1) {
        this.due--;
        const far = rear && (!front || this.next % 2) ? WHEELS.rear : WHEELS.front, x = r.x - fx * far, z = r.z - fz * far;
        const d = this.drops[this.next]; this.next = (this.next + 1) % N;
        const seed = Math.random(), side = Math.random() < .5 ? -1 : 1, force = Math.sqrt(kick) * (.5 + .5 * seed) * (this.wet ? 1 : 1.45);
        d.seed = seed; d.age = 0; d.foam = Math.random() < .2; d.level = r.water;
        d.size = d.foam ? .12 + .09 * seed : .006 + .015 * Math.random();
        d.pos.set(x - fz * side * .04, d.level + .04, z + fx * side * .04);
        const out = side * (d.foam ? .42 : (.65 + Math.random() * 1.7) * force), along = r.v * (d.foam ? -.07 : Math.random() * .45 - .2);
        d.v.set(fx * along - fz * out, d.foam ? 0 : .4 + force * 2.5, fz * along + fx * out);
      }
    }
    this.wet = down;
    let count = 0;
    for (let i = 0; i < N; i++) {
      const d = this.drops[i];
      if (d.age >= 1) continue;
      d.age += dt / (d.foam ? .58 : 1);
      d.pos.addScaledVector(d.v, dt);
      if (!d.foam) d.v.y -= dt * 9.81;
      if (d.age >= 1 || d.pos.y < d.level || r.calm) { d.age = 1; continue; }
      const size = d.size * (d.foam ? 1 + d.age : 1);
      this.mesh.setMatrixAt(count, m.makeScale(size, size * (1 + Math.abs(d.v.y)), size).setPosition(d.pos));
      this.mesh.setColorAt(count++, colour.setRGB((1 - d.age) * (d.foam ? .65 : 1), +d.foam, d.seed));
    }
    this.mesh.visible = count > 0; this.mesh.count = count;
    if (count) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }

  close() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
