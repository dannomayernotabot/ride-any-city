import * as THREE from 'three';
import { unlike } from '../../scene/people';
import type { Doing } from '../../scene/poses';
import { world as air } from '../../scene/materials';
import { bit } from '../../scene/wear';
import type { Model, Site } from '../corner';
import { type Guest, Line, Rail, Visitors } from '../corner/visitors';
import type { P2 } from '../kit';
import { stations } from './kitchen';
import { LEDGE } from './brick';
import { FLOOR, PLANS, type Area, type Spot } from './plan';

type Place = Spot | 'queenanne';
const right = Math.PI / 2;

// At night the white ceiling and the pavement below it throw light at people from all sides. The map of lamps only knows one direction for each spot, so whoever
// turned their back to it stood there like a black cut-out. It reaches a few metres past the edge of the roof.
const BRICK: Area[] = [{ x0: -2.3, x1: 1.5, z0: -9.4, z1: -3.3 }, { x0: -13.6, x1: -3, z0: -4.6, z1: -3 }];
const roofs = (place: Place): Area[] => place === 'queenanne' ? BRICK : [PLANS[place].roof];
function glow(all: Guest[], over: Area[]) {
  const night = air.night.value;
  for (const g of all) if (g.lamp < .5) {
    const away = Math.min(...over.map(r => Math.hypot(Math.max(r.x0-g.x,0,g.x-r.x1), Math.max(r.z0-g.z,0,g.z-r.z1))));
    g.lamp = .48*night*Math.max(0,1-away/3.5)**2;
  }
}
class Queue extends Line {
  constructor(site: Site, way: Rail, leave: Rail, private over: Area[]) { super(site,way,leave,.95,[Infinity,0],3,{ few: 2, from: 70 }); }
  protected live(dt: number, me: { x: number; z: number }) { super.live(dt,me); glow(this.all,this.over); }
}

// The staff and the customers inside stand on a single level even where the parking lot slopes.
class Regulars extends Visitors {
  constructor(site: Site, private place: Place) { super(site, [], 125); }
  protected live() { glow(this.all,roofs(this.place)); }
  protected fill() {
    const { place, site } = this;
    const add = (x: number, z: number, yaw: number, ways: Doing[], floor: 'room' | 'curb' | 'apron' | 'lot' = 'lot') => {
      const some = () => unlike(this.all.map(o => o.dress).reverse(), this.cast, floor === 'room' ? 0 : this.chill);
      let d = some();
      if (ways.includes('sell')) {
        // No cap fits over a hood or wild hair.
        for (let k = 0; k < 9 && this.cast[d.who].wild; k++) d = some();
        d.kit = bit('cap') | bit('apron');
        new THREE.Color(place === 'broadway' ? 0x2f6b46 : 0x3a5f8f).toArray(d.ink);
        d.ink[3] = 1; d.ink[8] = place === 'broadway' ? 0x25292e : 0x2b4d86; d.ink[9] = 0xe8e4da;
      }
      // The curb pose sits .14 m above the feet before scaling. The lot stops are .13 m high.
      if (ways[0] === 'curb') d.size = place === 'queenanne' ? 1 : .13/.14;
      const g = this.guest(d, ways);
      Object.assign(g, { x, z, yaw });
      if (floor === 'room') { g.lamp = 1; g.y = .05 + (place === 'queenanne' ? 0 : FLOOR); }
      else if (floor === 'curb') g.y = LEDGE - .14; // the feet stand on the walk, and the ledge is as high as the seat of the pose
      else this.stand(g);
      // Start seated instead of blending in from a walk.
      g.act.step(.4, 0);
    };
    const serve = (x: number, z: number, yaw: number) => add(x, z, yaw, ['sell','talk','sell','offer'], 'room');
    const eat = (x: number, z: number, yaw: number) => {
      for (const dx of [0,.75,-.75,1.5,-1.5]) for (const dz of [0,1,-1,2,-2]) {
        if (!site.clear(x+dx,z+dz,.72) || this.all.some(g => Math.hypot(x+dx-g.x,z+dz-g.z) < .95)) continue;
        add(x+dx,z+dz,yaw,['drink','talk','drink']); return;
      }
    };
    if (place === 'queenanne') {
      for (const z of [.1,2.3]) serve(-2.55,z,-right);
      for (const z of [1,3.4]) serve(-.9,z,right);
      for (const z of [.1,2.3]) add(-4.2,z,right,['read','talk','clasp'],'room');
      for (const s of [-1,1]) {
        add(-9+s*.81,-1.85,-s*right,['sitCup','sitTalk'],'room');
        add(-9+s*.52,-4.31,0,['curb'],'curb');
      }
      eat(-7,-8,.8); eat(-8.2,-7.5,2.2);
      return;
    }
    const plan = PLANS[place], { glass: g, open } = plan, mid = (g.x0 + g.x1) / 2;
    const { right: hot, left, mix, fry, cold, salad, small } = stations(plan);
    for (const x of open) serve(x,g.z0+1.15,0);
    if (open.length === 2) {
      add(mid,g.z0+1.24,Math.PI,['clasp','sell','talk'],'room');
      add(mid-.66,g.z1-1.42,Math.PI,['talk','sell','offer'],'room');
    }
    serve(mid+.65,g.z1-1.42,Math.PI);
    add(hot-.78,mix,right,['offer','sell','talk'],'room');
    add(hot-.78,fry,right,['sell','clasp','sell'],'room');
    add(left+.77,salad,-right,['sell','talk','clasp'],'room');
    // Reach round the near door so the fridge doesn't hide the whole worker.
    add(left+.94,cold-(small?.17:.61),-right-(small?.25:.57),['talk','clasp','sell'],'room');
    // On the concrete stops along the side glass, facing the lot.
    for (const s of [-1,1]) add((s < 0 ? g.x0 : g.x1)+s*1.2, (g.z0+g.z1)/2, s*right, ['curb'], 'apron');
    if (place === 'broadway') {
      add(-.62,-11.14,right,['drink','talk'],'apron'); add(.62,-11.87,-right,['drink'],'apron');
    }
    // Each line can have three waiting and one leaving. Keep room for all of them.
    if (place !== 'wallingford') eat(g.x1+4,g.z0+1.5,right);
    if (place === 'lakecity' || place === 'holman') {
      eat(g.x0-4,g.z0+1.5,-right); eat(g.x1+5.2,g.z0+.6,-2.4);
    }
  }
}

// Paths start at the lip of the counter. Two lanes follow the same bends, so a customer
// with a shake can pass the whole line without walking through it.
function* paths(site: Site, place: Spot, i: number) {
  const plan = PLANS[place], x = plan.open[i], z = plan.glass.z0-.82, s = x < 0 ? -1 : 1;
  const points: P2[] = [[x,z]];
  switch (place) {
    case 'broadway': points.push([x,-13],[x+s,-14.7],[s*61,-14.7]); break;
    case 'wallingford': {
      const u = i === 2 ? 3.2 : x, v = [-22.5,-26,-25][i];
      points.push([x,-12],[u,-17],[u,v+2],[u+2*s,v],[s*(i === 1 ? 54 : 56),v]); break;
    }
    case 'lakecity': points.push([x,-20],[s*4,-32],[s*6,-34.8],[s*50,-34.8]); break;
    case 'holman': points.push([x,-11],[x+12*s,-20-7*s],[x+21*s,-23-13*s],s < 0 ? [-58,11] : [46,-54]); break;
  }
  const path = new Rail(points), way: P2[] = [], leave: P2[] = [[x,z]];
  for (let d = 0; d <= Math.min(70,path.long); d += .5) {
    const { x: a, z: b } = path.at(d), before = path.at(Math.max(0,d-1.5)), after = path.at(Math.min(path.long,d+1.5));
    const turn = Math.atan2(after.x-before.x,before.z-after.z), u = s*Math.cos(turn), v = s*Math.sin(turn);
    let offset = 0;
    if (d) for (const k of [0,.35,-.35,.7,-.7,1,-1,1.4,-1.4,1.8,-1.8,2.2,-2.2,2.6,-2.6,3,-3]) {
      if (site.clear(a+u*k,b+v*k,.55) && site.clear(a+u*(k+1.07),b+v*(k+1.07),.55)) { offset = k; break; }
    }
    way.push([a+u*offset,b+v*offset]);
    leave.push([a+u*(offset+1.07),b+v*(offset+1.07)]);
    if (d % 6 === 0) yield;
  }
  for (const p of [way,leave]) for (let n = 0; n < 3; n++) for (let j = 2; j < p.length-1; j++) {
    const q = p[j].map((v,k) => (p[j-1][k]+2*v+p[j+1][k])/4) as P2;
    if (Math.abs(q[0]-p[j][0])+Math.abs(q[1]-p[j][1]) > .001 && site.clear(...q,.48)) p[j] = q;
    if (j % 50 === 0) yield;
  }
  return [new Rail(way), new Rail(leave)] as const;
}

export function* people(site: Site, place: Place): Model {
  const show: Parameters<Site['folk']>[0][] = [], shared = { ...site, folk: (f: typeof show[number]) => show.push(f) };
  const groups: Visitors[] = [new Regulars(shared, place)];
  if (place !== 'queenanne') for (const i of PLANS[place].open.keys()) {
    const [way, leave] = yield* paths(site, place, i);
    groups.push(new Queue(shared,way,leave,roofs(place)));
  }
  site.folk((dt,walkers,me) => { for (const f of show) f(dt,walkers,me); });
  return { object: new THREE.Group(), move: (_t,_night,x,z) => {
    if (Math.hypot(x,z) < 60) for (const g of groups) g.solid();
  } };
}
