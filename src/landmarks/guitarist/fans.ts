import { world as shared } from '../../scene/materials';
import { Act, unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { pivot, turnTo, yawTo } from '../../scene/streets';
import { bit } from '../../scene/wear';
import type { Walkers } from '../../scene/walkers';
import type { Site } from '../corner';
import { type Guest, Visitors } from '../corner/visitors';

type Walker = Walkers['all'][number];
interface Point { x: number; z: number }
interface Fan extends Guest { way: Doing; usual: Doing; v: number; retry: number }
interface Stop { at: Point; face: Point; do: Doing }
interface Moment { spots: Stop[]; secs: number; leave?: boolean }

const middle = { x: 0, z: 0 };
const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
const towards = (a: Point, b: Point) => yawTo(b.x - a.x, b.z - a.z);
const rain = () => shared.wet.value > .8;
const stop = (at: Point, doing: Doing = 'standL', face = middle): Stop => ({ at, do: doing, face });

export class Fans extends Visitors {
  private party: Fan[] = [];
  private plan: Moment[] = [];
  private wait = 0;
  private since = 0;
  constructor(site: Site) { super(site, [], 110); }
  // Somebody drawn for the last time here must not meet their own body on the street.
  solid() { for (const g of this.party) this.site.solid(g.x, g.z, .24 * g.dress.size); }

  /** Broadway runs north and south. Measure east from the rock, then turn into the model's frame. */
  private point(east: number, south: number) {
    const a = this.site.at().turn, c = Math.cos(a), s = Math.sin(a);
    return { x: east*c + south*s, z: south*c - east*s };
  }
  private clear = (q: Point) => this.site.clear(q.x, q.z, .31);

  private visit(dir: number, pair: boolean, first = false) {
    const p = (e: number, s: number) => this.point(e, s);
    // Somebody who comes from the menu looks north-east from the bike lane and covers a strip to the right of the
    // rock. One friend stands on the right of that strip, the other on the left of the rock, so that both can be seen.
    const camera = [p(-.3, 2.85), p(-.12, 2.95), p(-.5, 2.95)].find(this.clear);
    const pose = [p(-.9, -.86), p(-.94, -1.02), p(-.86, -1.15)].find(this.clear);
    if (!camera || pair && !pose) return false;
    const plan: Moment[] = [];
    let swap = false;
    const add = (secs: number, a: Stop, b?: Stop, leave = false) => {
      const spots = b && pair ? [a, b] : [a];
      plan.push({ secs, spots: swap ? spots.reverse() : spots, leave });
    };
    // Pass either side of the tree 2.7 m north of the rock. First always comes the one who poses, on the side of the kerb.
    const north = [p(-1.06,-3.9), p(1.04,-3.9)], south = [p(-.47,3.9), p(1.04,3.9)];
    const kerb = p(-.95,1.13), wall = p(1.04,.14);
    const way = (q: Point[]) => add(0, stop(q[0]), stop(q[1]));
    let out = dir > 0 ? -.47 : -1.06;
    if (!first) {
      way(dir > 0 ? north : south);
      if (!pair) { if (dir > 0) add(0, stop(kerb)); }
      else way(dir > 0 ? [pose!, wall] : [kerb, p(1.04,2.9)]);
    }
    if (pair && pose) {
      const shoot = () => add(5.2, stop(pose, 'rock', camera), stop(camera, 'snap', p(-.4,-.3)));
      const chat = (t: number) => add(t, stop(pose, 'talk', camera), stop(camera, 'talk', pose));
      if (!first) add(1.5, stop(pose, 'hip', camera), stop(camera));
      shoot(); chat(3.6);
      const behind = p(.52,-1.3);
      if (!rain() && (first || Math.random() < .48) && this.clear(behind)) {
        // They change places, each on their own side around the rock.
        way([kerb, wall]); way([camera, behind]); swap = true; shoot(); chat(3.4);
      } else {
        add(3.6, stop(pose, 'hip', camera), stop(camera, 'read')); chat(3.2);
      }
    } else {
      const look = (['hip','standL','pockets'] as const)[Math.floor(Math.random()*3)];
      add(4 + 2*Math.random(), stop(camera, look)); add(4.8, stop(camera, 'snap'));
      const other = p(.55, 2.35), again = Math.random() < .45 && this.clear(other);
      if (again) { add(3.2, stop(other, 'snap')); if (dir > 0) out = .55; }
      add(5, stop(again ? other : camera, 'read'));
    }
    // Give them back already facing along the street, clear of the tree and the rock.
    if (!pair) { if (dir < 0) add(0, stop(kerb)); }
    else way(dir > 0 ? [kerb, p(1.04,2.9)] : [pose!, wall]);
    add(0, stop(p(out, dir*3.9), 'standL', p(out, dir*6)), stop(p(1.04, dir*3.9), 'standL', p(1.04, dir*6)), true);
    for (const [i,m] of plan.entries()) for (const [j,s] of m.spots.entries()) {
      if (!this.clear(s.at)) return false;
      // At a bend, turn towards the next stretch instead of looking at the statue.
      if (!m.secs && !m.leave) s.face = plan[i+1].spots[j].at;
    }
    this.plan = plan; this.since = this.time;
    return true;
  }

  protected fill() {
    if (!this.visit(1, true, true)) return;
    for (const { at, face, do: doing } of this.plan[0].spots) {
      const d = unlike(this.all.map(o => o.dress), this.cast, this.chill);
      // One wants to see the faces of these two, and a woollen hat sits low.
      d.kit &= ~bit('beanie');
      const g = this.guest(d, [rain() && doing === 'rock' ? 'hip' : doing]);
      this.party.push(Object.assign(g, at, { yaw: towards(at, face), change: Infinity, until: Infinity, way: 'walk' as const, usual: 'standL' as const, v: 0, retry: 0 }));
      g.act.step(.4, 0); this.stand(g);
    }
  }

  private invite() {
    const { x, z, turn } = this.site.at(), { all } = this.walkers;
    const fits = (w: Walker) => w.on && w.job === 'walk' && !w.dress.head && w.dress.size > .8 && ['walk','stroll','sip','text'].includes(w.way)
      && w.x > x-1.03 && w.x < x+1.4 && Math.abs(w.z-z) > 4.3 && Math.hypot(w.x-x,w.z-z) < 9.3 && (w.z-z)*Math.cos(w.yaw) > .72*Math.abs(w.z-z);
    for (const w of all) {
      if (!fits(w)) continue;
      // Walkers.join records the pair on the second walker only.
      const mate = w.mates.find(o => o !== w) ?? all.find(o => o !== w && o.on && o.mates.includes(w));
      const friends = mate ? [w,mate] : [w];
      if (w.mates.length > 2 || !friends.every(fits)) continue;
      const pair = friends.length === 2;
      if (pair && (gap(friends[0], friends[1]) < .6 || gap(friends[0], friends[1]) > 1.5)) continue;
      if (!this.visit(w.z < z ? 1 : -1, pair)) return;
      for (const f of [...friends].sort((a,b) => a.x-b.x)) {
        const g = this.guest(f.dress, [f.rest]);
        this.party.push(Object.assign(g, this.site.near(f.x,f.z), { yaw: f.yaw-turn, act: f.act, look: f.look,
          way: f.way, usual: f.rest, v: f.v, retry: 0, change: Infinity, until: Infinity }));
        // The empty place can be used again immediately, even for somebody standing still.
        f.on = null; f.mates = []; f.act = new Act(f.seed); f.dress = { ...f.dress, ink: f.dress.ink.slice() };
      }
      // Walkers already drew them this frame.
      this.all.length = 0;
      return;
    }
  }

  protected live(dt: number, me: Point) {
    this.all.length = 0;
    if (!this.party.length) {
      if ((this.wait -= dt) <= 0) { this.wait = rain() ? 7 : .35; if (!rain() || Math.random() < .32) this.invite(); }
      return;
    }
    const moment = this.plan[0];
    let ready = true;
    for (let i = this.party.length - 1; i >= 0; i--) {
      const g = this.party[i], spot = moment.spots[i];
      this.all.push(g);
      if (!this.move(g, spot, dt, me, !!moment.leave)) { ready = false; continue; }
      if (!moment.leave || (g.retry -= dt) > 0) continue;
      const q = this.site.far(g.x,g.z);
      if (this.walkers.adopt(g.dress, g.act, g.way, g.usual, q.x, q.y+g.y, q.z, g.yaw+this.site.at().turn, g.v)) {
        this.party.splice(i,1); moment.spots.splice(i,1);
      } else g.retry = .55;
    }
    // Keep drawing them through the frame of the handover.
    if (!this.party.length) this.wait = 15 + 35*Math.random();
    if (ready && !moment.leave && (moment.secs -= dt) <= 0 && (this.plan.length > 2 || this.time-this.since >= 18)) this.plan.shift();
  }

  private move(g: Fan, spot: Stop, dt: number, me: Point, leave: boolean) {
    const { at, face } = spot, far = gap(g,at), going = far > .005;
    const yaw = towards(g, going ? at : face), [by,feet] = pivot(g.yaw, yaw, dt);
    g.yaw += by;
    const angle = Math.abs(turnTo(g.yaw, yaw));
    g.v = going ? Math.min(1.28, g.v + 2.1*dt, leave ? 1.28 : Math.sqrt(3*far), Math.max(0, 1.6 - 2*angle)) : 0;
    let step = Math.min(far, g.v*dt);
    if (step) {
      const next = { x: g.x + (at.x-g.x)*step/far, z: g.z + (at.z-g.z)*step/far };
      const blocks = (o: Point, radius: number) => gap(next,o) < radius && gap(next,o) < gap(g,o);
      if (blocks(me,1.24) || blocks(middle,.85) || this.party.some(o => o !== g && blocks(o,.6))) step = g.v = 0;
      else { g.x = next.x; g.z = next.z; }
    }
    if (step || Math.abs(by) > .0001 || going) this.stand(g);
    const walk = Math.max(step,feet);
    if (walk) {
      g.act.to(g.way); g.act.step(dt, walk / this.cast[g.dress.who].stride / g.dress.size);
    } else {
      g.rest = going ? g.usual : spot.do === 'rock' && rain() ? 'hip' : spot.do;
      g.act.to(g.rest);
    }
    return leave ? far-step <= .005 && angle < .14 : !going && !feet;
  }
}
