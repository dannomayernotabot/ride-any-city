import * as THREE from 'three';
import type { Probe } from '../shared/cars';
import { plan } from '../machine';
import { smooth } from '../shared/geo';
import type { World } from '../world';
import { beams, bridge } from './lamps';
import type { Eye } from './many';
import { world as shared } from './materials';
import type { Props } from './props';
import type { Stream } from './stream';
import { Streets } from './streets';
import { Traffic } from './traffic';
import { seattle, Transit } from './transit';
import { Wake } from './wake';
import { type Me, Walkers } from './walkers';
import { Wheels } from './wheels';
import { Wild } from './wild';

/** Everything that lives and moves: people, traffic and animals. */
export class Life {
  readonly group = new THREE.Group();
  readonly streets: Streets; readonly walkers: Walkers; readonly cars: Traffic; readonly transit: Transit; private wheels = new Wheels(); private wake = new Wake(150); private stream: Stream | null = null; private gone = false; private wild: Wild | null = null;
  /** From 0 to 1: how much is going on around the rider. */ busy = 0;

  constructor(world: World, private props: Props, private eye: Eye, most = plan.cars, folk = plan.folk) {
    // Where leaves turn yellow people wear jackets.
    const chill = world.region.snow ? 1 : smooth(0, 0.2, world.region.fall) * 0.72;
    this.streets = new Streets(world); this.transit = new Transit(this.streets, eye); this.walkers = new Walkers(this.streets, props, eye, folk, chill);
    this.cars = new Traffic(this.streets, props, props.fleet, eye, most, this.transit, this.wheels, this.walkers.crowd, this.wake, chill);
    this.group.add(this.walkers.group, this.transit.group, this.wheels.group, this.wake.group);
    // Crows and gulls live in Seattle; other cities have other birds.
    if (seattle(world.origin)) { this.wild = new Wild(this.streets, props, eye, 0.6); this.group.add(this.wild.group); }
  }
  /** The freeways have a stream of their own, fetched while one already rides. Cars change over between it and the town where a ramp ends. */
  async freeways() {
    const { Stream } = await import('./stream');
    if (this.gone) return;
    const stream = (this.stream = new Stream(this.streets, this.props.fleet, this.eye, this.wake)); this.cars.freeway = stream; stream.take = (c) => this.cars.take(c); stream.town = () => this.cars.ramps();
    this.group.add(stream.group);
  }
  /** Above 0 for a while after somebody has sounded the horn. */
  get honk() { return Math.max(this.cars.honk, this.stream?.honk ?? 0); }
  /** How much traffic there is around here, from 0 to 1. */ get traffic() { return Math.min(1, this.cars.room / 40); }
  /** Keeps a point out of moving cars and people, as World.push does for whatever stands still. */
  push(p: Probe, r: number, y: number): number { return Math.max(this.cars.push(p, r, y), this.stream?.push(p, r, y) ?? 0, this.transit.push(p, r, y), this.walkers.push(p, r, y)); }
  update(dt: number, me: Me, camera: THREE.Camera) {
    const alive = this.streets.learn();
    if (alive) { this.walkers.forget(alive); this.cars.forget(alive); }
    if (this.streets.around(dt, me.x, me.z)) {
      this.busy = smooth(6, 62, this.streets.bustle(me.x, me.z)); this.transit.around(me.x, me.z); this.cars.count();
      this.walkers.spots = this.transit.here.map((s) => ({ ...s, many: 2 + Math.round(this.busy * 5) })); this.walkers.count(this.busy, me.x, me.z);
    }
    // Whoever rides a bike belongs to the traffic, but is drawn with all the other people.
    const { crowd } = this.walkers; this.eye.look(camera); crowd.begin(); this.wheels.begin(); this.wake.begin();
    // Snow throws back so much light that a weak lamp is enough.
    bridge.y = me.deck && me.y > this.streets.world.land(me.x, me.z) + 3 ? me.y : NaN; beams.length = 0; beams.push(me.x, me.z, me.yaw, shared.snow.value ? -0.42 : -1.6);
    this.cars.update(dt, me, (fn) => this.walkers.crossing(fn)); this.stream?.update(dt, me); this.props.fleet.show();
    this.walkers.update(dt, me, this.busy); for (const b of this.streets.world.bystanders) b.show?.(dt, this.walkers, me); this.transit.hired(this.wheels);
    crowd.done(); this.wheels.done(); this.wake.done(); this.wild?.update(dt, me, shared.night.value > 0.5);
  }
  close_() { this.gone = true; this.walkers.close(); this.transit.close(); this.wheels.close(); this.wake.close(); this.stream?.close(); this.wild?.close(); this.group.removeFromParent(); }
}
