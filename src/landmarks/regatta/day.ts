import * as THREE from 'three';
import type { Sound } from '../../audio';
import { mix } from '../../shared/geo';
import type { Walkers } from '../../scene/walkers';
import type { World } from '../../world';
import { Boats } from './boats';
import { Fans } from './crowd';
import { Noise } from './noise';
import { Regatta } from './race';
import { Rowers } from './rowers';
import { walls } from './walls';

export class Day {
  private work: Generator<unknown> | undefined = this.build();
  private boats?: Boats; private noise?: Noise; private folk?: World['bystanders'][number];
  private night = 0; race?: Regatta;
  private release?: () => void;
  constructor(private root: THREE.Object3D, private world: World, private sound?: Sound) {}
  visit(night: number) {
    this.night = night;
    if (!this.work) return;
    const until = performance.now() + 2;
    do {
      if (this.work.next().done) { this.work = undefined; break; }
    } while (performance.now() < until);
  }

  private *build() {
    const { root, world } = this, p = root.position;
    const quay = yield* walls(), beams = (quay.getObjectByName('Floodlights') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    root.add(quay); root.visible = true;
    yield;
    const boats = this.boats = new Boats(); root.add(boats.group);
    yield;
    const r = this.race = new Regatta(), rowers = new Rowers(), eye = new THREE.Vector3(), ear = { x: 0, y: 0, z: 0, yaw: 0 };
    const hulls = [...r.shells,r.launch], height = hulls.map(() => ({ y: NaN, to: p.y, next: 0 }));
    let time = 0, ready = false;
    // Hull, oars and rowers all use the same eased sample, even when asked about a seat off centre.
    const level = (x: number, z: number) => {
      let best = Infinity, y = p.y;
      for (let i = 0; i < hulls.length; i++) {
        const b = hulls[i], d = (b.x-x)**2 + (b.z-z)**2;
        if (!b.away && d < best) { best = d; y = height[i].y; }
      }
      return y;
    };
    const water = (x: number, z: number) => level(x,z) - p.y;
    const ground = (x: number, z: number, deck: boolean) => {
      const u = p.x+x, v = p.z+z;
      if (!world.tile(u,v)) return NaN;
      if (deck) {
        const floor = world.floor(u,v,Infinity);
        return floor.deck && floor.y > p.y+10 ? floor.y : NaN;
      }
      return world.land(u,v) + world.rise(u,v);
    };
    yield;
    const fans = new Fans(p.y); root.add(fans.group);
    yield;
    const noise = this.noise = this.sound && new Noise(this.sound,p.y);
    const folk: World['bystanders'][number] = { x: p.x, z: p.z, bodies: fans.bodies, show: (dt, walkers, me) => {
      folk.x = me.x; folk.z = me.z;
      ear.x = me.x-p.x; ear.y = me.y-p.y; ear.z = me.z-p.z; ear.yaw = me.yaw;
      // Life has just taken the camera position for this frame's crowd.
      const camera = walkers.crowd['eye']?.at ?? me;
      eye.set(camera.x-p.x,camera.y-p.y,camera.z-p.z);
      // They go on racing in the evening, under floodlights.
      time += dt; beams.emissiveIntensity = 9 * this.night;
      if (ready) r.update(dt,eye);
      for (let i = 0; i < hulls.length; i++) {
        const b = hulls[i], h = height[i]; if (b.away) continue;
        if (time >= h.next) {
          h.next = time + .5;
          const u = p.x+b.x, v = p.z+b.z;
          if (world.tile(u,v) && world.wet(u,v)) h.to = world.bed(u,v);
        }
        h.y = Number.isFinite(h.y) ? mix(h.y,h.to,1-Math.exp(-dt*4)) : h.to;
      }
      boats.update(ready ? dt : 0,r,eye,this.night,water);
      if (!ready) {
        ready = boats.group.children.some(o => o.visible);
        if (!ready) return;
      }
      rowers.show(dt,walkers,r,me,p.x,p.z,level);
      fans.show(dt,walkers,r,me,p.x,p.z,ground);
      if (Math.abs(ear.x) < 15 && Math.abs(ear.z) < 40 && ear.y > 10) {
        if (!this.release) this.bridge(walkers,fans.bodies);
      } else if (this.release) { this.release(); this.release = undefined; }
      noise?.update(r,ear,fans);
    } };
    world.bystanders.push(folk); this.folk = folk;
  }

  // On high decks Rider skips World.push entirely. Let this city's pedestrian check
  // see the same nearby bodies up on the bridge, without blocking the path underneath.
  private bridge(walkers: Walkers, bodies: number[]) {
    const push = walkers.push, at = this.root.position;
    const onDeck: Walkers['push'] = (p,r,y) => {
      let hit = push.call(walkers,p,r,y);
      if (y < at.y+10 || Math.abs(p.x-at.x) > 11 || Math.abs(p.z-at.z) > 26) return hit;
      for (let i = 0; i < bodies.length; i += 3) {
        const dx = p.x-bodies[i], dz = p.z-bodies[i+1], d = Math.hypot(dx,dz), k = bodies[i+2]+r*.7-d;
        if (k <= 0) continue;
        p.x += k*(d ? dx/d : Math.sign(at.x-p.x)); p.z += d ? k*dz/d : 0; hit = Math.max(hit,k);
      }
      return hit;
    };
    walkers.push = onDeck;
    this.release = () => { if (walkers.push === onDeck) walkers.push = push; };
  }

  close() {
    this.work?.return(undefined);
    const i = this.folk ? this.world.bystanders.indexOf(this.folk) : -1;
    if (i >= 0) this.world.bystanders.splice(i,1);
    this.release?.(); this.noise?.close(); this.boats?.close();
    const materials = new Set<THREE.Material>();
    this.root.traverse(o => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      if (o instanceof THREE.InstancedMesh) o.dispose();
      o.geometry.dispose();
      if (!o.userData.shared) for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    });
    for (const m of materials) { if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose(); m.dispose(); }
    this.root.clear();
  }
}
