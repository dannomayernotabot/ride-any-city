import * as THREE from 'three';
import type { Sound } from '../../audio';
import { lend } from '../../scene/around';
import { settled } from '../../shared/ask';
import type { World } from '../../world';
import { edge, type Game, type Make, type Part, type Rider, type Site, TUNNEL, weak } from './types';

// Game day at the stadium. The parts are fetched when the rider comes near, built a little with each picture, and thrown away
// when the rider has gone. play.ts comes first, because all others look at what it says.
const PARTS: [string, () => Promise<Make>][] = [
  ['play', () => import('./play').then((m) => m.play)],
  ['field', () => import('./field').then((m) => m.field)],
  ['crowd', () => import('./crowd').then((m) => m.people())],
  ['outside', () => import('./outside').then((m) => m.outside)],
  ['sound', () => import('./sound').then((m) => m.noise)],
];
/** How near one has to come, and how far away it all ends. */
const NEAR = 900, FAR = 1250;

export const newGame = (): Game => ({
  t: 0, phase: 'huddle', since: 0, kind: 'run', ball: { x: 0, y: 0.3, z: 0, flies: false, vx: 0, vy: 0, vz: 0 }, thrill: 0.2, mood: 0, events: [],
  home: 17, away: 14, quarter: 4, clock: 412, ticks: true, hurry: 25, rests: { home: 3, away: 2 }, raise: -1, has: 'home', way: -1, down: 1, togo: 10, spot: 62, line: 52, wave: -1,
});

/** One visit: from the first fetch until the rider is far away or the city is closed. */
class Show {
  readonly group = new THREE.Group(); private parts: Part[] = []; private work: { name: string; steps: ReturnType<Make> }[] = []; private closed = false; private then = NaN;
  private bodies: number[] = []; private by: World['bystanders'][number]; private game = newGame(); private me: Rider = { x: 0, y: 0, z: 0, yaw: 0, v: 0, away: Infinity, inside: false }; private site: Site;
  constructor(private o: THREE.Object3D, private world: World, sound?: Sound) {
    const p = o.position, { bodies, me } = this, shows: Parameters<Site['folk']>[0][] = [], lamps: number[] = [];
    this.group.name = 'Game day'; this.group.position.copy(p); o.parent!.add(this.group); o.parent!.addEventListener('removed', this.close);
    // The rider's circle of bodies goes along with the rider, because the city only looks forty metres around it.
    this.by = { x: p.x, z: p.z, bodies, show: (dt, walkers, rider) => { me.y = rider.y - p.y; me.yaw = rider.yaw; me.v = rider.v; for (const f of shows) f(dt, walkers, rider); } };
    world.bystanders.push(this.by);
    this.site = { game: this.game, me, sound, world, small: weak(), at: p,
      ground: (x, z) => world.land(p.x + x, p.z + z) + world.rise(p.x + x, p.z + z) - p.y,
      solid: (x, z, r) => { if (Math.abs(x - me.x) < 6 + r && Math.abs(z - me.z) < 6 + r) bodies.push(p.x + x, p.z + z, r); },
      lamps: (l) => { l.forEach((v, i) => lamps.push(v + ([p.x, p.y, p.z][i % 10] ?? 0))); lend(this, lamps); },
      folk: (f) => { shows.push(f); } };
    addEventListener('webglcontextlost', this.close, true); // once the card is back all of it is made anew
    void settled.then(() => { for (const [name, load] of PARTS) this.fetch(name, load, 3); });
  }
  /** What does not come is asked for again a few times. */
  private fetch(name: string, load: () => Promise<Make>, more: number) {
    load().then((make) => { if (!this.closed) this.work.push({ name, steps: make(this.site) }); }, (e) => { console.warn('game day', name, e); if (more && !this.closed) setTimeout(() => this.fetch(name, load, more - 1), 24000 / 2 ** more); });
  }
  /** Hangs a finished part in and shows it when the graphics card knows its shaders. */
  private async hang(name: string, part: Part) {
    if (name === 'play') this.parts.unshift(part); else this.parts.push(part);
    const { object } = part; if (!object) return;
    object.name ||= name; // the live picture on the board looks for the players
    object.visible = false; this.group.add(object); this.group.updateMatrixWorld(true);
    await this.world.arrive?.(object).catch(() => {});
    if (!this.closed) object.visible = true;
  }
  update(time: number, night: number, x: number, z: number) {
    const { game, me } = this, dt = Math.min(0.1, Math.max(0, time - this.then || 0)); this.then = time;
    this.group.position.copy(this.o.position);
    me.x = x; me.z = z; me.away = Math.hypot(x, z); me.inside = edge(x, z) < 1 || (x > TUNNEL.from && x < TUNNEL.to && z < 0 && z > TUNNEL.wall);
    this.by.x = this.o.position.x + x; this.by.z = this.o.position.z + z; this.bodies.length = 0;
    game.t += dt; game.since += dt; game.events.length = 0;
    const start = performance.now();
    while (this.work.length && performance.now() - start < 2) {
      const { name, steps } = this.work[0];
      try { const next = steps.next(); if (next.done) { this.work.shift(); void this.hang(name, next.value); } } catch (e) { console.warn('game day', name, e); this.work.shift(); }
    }
    for (const p of this.parts) p.update(dt, night);
  }
  close = () => {
    if (this.closed) return;
    this.closed = true; removeEventListener('webglcontextlost', this.close, true); lend(this); this.o.parent?.removeEventListener('removed', this.close); this.group.removeFromParent();
    const i = this.world.bystanders.indexOf(this.by); if (i >= 0) this.world.bystanders.splice(i, 1);
    for (const p of this.parts) p.close?.();
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) || o.userData.shared) return;
      if (o instanceof THREE.InstancedMesh) o.dispose();
      o.geometry.dispose(); o.customDepthMaterial?.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { m.map?.dispose(); m.dispose(); }
    });
    delete this.o.userData.show;
  };
}

/** The visit of the stadium: see Landmark. */
export function gameday(o: THREE.Object3D, time: number, night: number, x: number, z: number, world: World, sound?: Sound): boolean {
  const away = Math.hypot(x, z), show = o.userData.show as Show | undefined;
  if (!show) { if (away < NEAR) o.userData.show = new Show(o, world, sound); }
  else if (away > FAR) show.close();
  else show.update(time, night, x, z);
  return false;
}
