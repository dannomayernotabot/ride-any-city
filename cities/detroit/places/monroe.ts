import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lights, made, shine, type Parts, type P3 } from '../../../src/landmarks/kit';
import { Act, dress, type Dress } from '../../../src/scene/people';

const iron = 0x283134, cream = 0xf3dfbd, navy = 0x253e69, wine = 0x76242a;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);

// Local x follows Monroe east from Beaubien. The south wall recedes a little at each bay.
function monroe() {
  const paint: Parts = [], wire: Parts = [], bulbs: Parts = [];
  const bulb = dye(new THREE.OctahedronGeometry(.088, 1).scale(1, 1.36, 1), 0xffeab6);
  const socket = block(.055, .14, .055, 0, -.07, 0, iron);
  for (const [i, x] of [-33.5, -18.5, -12, -3, 7, 16, 26, 35, 45, 54].entries()) {
    const at = (t: number): P3 => [x + (i % 2 ? 1.3 : -1.3) * t, 6.9 - 4.9 * t * (1 - t), -7.85 + (15.35 + x * .012) * t];
    for (let k = 0; k < 10; k++) wire.push(dye(bar(at(k / 10), at((k + 1) / 10), .023, .023, 4), iron));
    for (let k = 1; k < 18; k++) {
      const [u, y, z] = at(k / 18);
      wire.push(socket.clone().translate(u, y, z));
      bulbs.push(bulb.clone().translate(u, y - .2, z));
    }
  }

  // The valance, piping and shade under the canvas read separately from a bike.
  function awning(x: number, z: number, w: number, c: number, stripes = 0) {
    const side = Math.sign(z), y = 3.26 - x * .002;
    const cloth = (u: number, width: number, tone: number) => {
      paint.push(block(width, .06, 1.85, 0, 0, 0, tone).rotateX(-side * .56).translate(u, y, z - side * .62),
        block(width, .3, .06, u, y - .62, z - side * 1.39, tone));
    };
    const n = stripes || 1;
    for (let i = 0; i < n; i++) cloth(x + ((i + .5) / n - .5) * w, w / n, stripes && i % 2 ? cream : c);
    paint.push(block(w, .044, .075, x, y - .76, z - side * 1.39, cream));
    for (let i = -1; i <= 1; i++) {
      const u = x + i * (w / 2 - .15);
      wire.push(block(.045, .045, 1.58, u, y - .52, z - side * .59, iron));
      bulbs.push(bulb.clone().translate(u, y - .6, z - side * .99));
    }
  }
  awning(-25, -7.45, 14.4, navy); awning(-11, -7.27, 10.5, 0x354d3e, 23);
  awning(3, -7.2, 13.8, wine); awning(16, -7.38, 7.7, navy, 17);
  awning(26, -7.36, 6.3, 0x6d4536); // The next shop already has a canopy.
  awning(-8, 7.16, 9.5, 0x513c39, 19); awning(19, 7.6, 11, 0x33473f);
  awning(42, 7.71, 12, wine);

  // The south frontage has three bays per shop, with the door in the middle.
  const bay = 2.378;
  for (const [first, count, c] of [[0, 9, wine], [9, 6, 0x55332e], [15, 9, 0x244046]]) {
    const start = -37.18 + first * bay, x = start + count * bay / 2, z = 7.26 + x * .014;
    for (const [y, h, d, colour] of [[3.45,.55,.34,c],[3.85,.18,.54,c],[3.98,.08,.6,iron]]) {
      paint.push(block(bay * count, h, d, 0, 0, 0, colour).rotateY(-.014).translate(x, y, z));
    }
    const post = join([block(.23, 3.25, .38, 0, 1.79, 0, c), block(.35, .28, .42, 0, .28, 0, iron),
      block(.34, .14, .48, 0, 3.12, 0, c), block(.28, .08, .41, 0, 2.98, 0, cream)]);
    for (let i = 0; i < count; i++) {
      const u = start + i * bay, v = 7.26 + u * .014;
      paint.push(post.clone().translate(u, 0, v));
      if (i % 3 !== 1) {
        paint.push(block(bay, .43, .32, 0, 0, 0, c).rotateY(-.014).translate(u + bay / 2, .44, v + bay * .007));
      }
      if (i % 3 === 0) {
        wire.push(block(.1, .1, .76, u, 2.85, v - .37, iron), block(.3, .1, .3, u, 2.76, v - .68, iron));
        bulbs.push(block(.19, .32, .19, u, 2.55, v - .68, cream));
      }
    }
  }
  return group(made(paint, 'paint'), made(wire, 'copper'), lights(bulbs, 0xffcf82));
}

// Pairs talking beside the doors, drawn in the same batches as the passing walkers.
type World = Parameters<NonNullable<Landmark['visit']>>[5];
function diners(o: THREE.Object3D, world: World) {
  const row: World['bystanders'][number] = { x: o.position.x, z: o.position.z, bodies: [] };
  const guests = [[-31, 5.96], [-25, -6.07], [-18, 6.46], [-9, -5.93], [-2, 6.28], [6, -5.95], [17, 6.5], [26, -6.08], [39, 6.32]]
    .flatMap(([u,v], i) => [-1,1].map((k,j) => {
      const a = -o.rotation.y, x = u + k * .55, z = v + .21 * k * Math.sin(i);
      return { x: row.x + x * Math.cos(a) - z * Math.sin(a), z: row.z + z * Math.cos(a) + x * Math.sin(a),
        yaw: a - k * Math.PI / 2 + .32 * k * Math.sin(i), act: new Act((i * .13 + j * .47) % 1, j ? 'talk' : i % 2 ? 'hip' : 'pockets'),
        suit: undefined as Dress | undefined };
    }));
  let evening = false;
  row.show = (dt, { crowd, chill }, me) => {
    row.bodies.length = 0;
    if (!o.visible || !crowd.cast.length || Math.hypot(me.x - row.x, me.z - row.z) > 95) return;
    guests.forEach((g, i) => {
      if (!evening && i % 4 >= 2) return;
      const { x, z, act } = g, far = Math.hypot(x - me.x, z - me.z);
      if (far > 45) return;
      if (far < 5) row.bodies.push(x, z, .21);
      const y = world.land(x,z) + .19;
      if (!crowd.sees(x,y,z,.5)) return;
      const who = (i * 7 + 2) % crowd.cast.length;
      const suit = g.suit ??= dress((.73 * i + .15) % 1, crowd.cast[who], who, chill);
      act.step(dt, 0);
      crowd.put(suit, act, x, y, z, g.yaw, Math.max(8.1, far * 1.9), .2 * Math.sin(act.t * 6.28));
    });
  };
  world.bystanders.push(row);
  function leave() {
    o.removeEventListener('removed', leave);
    delete o.userData.diners;
    const i = world.bystanders.indexOf(row);
    if (i >= 0) world.bystanders.splice(i, 1);
  }
  o.addEventListener('removed', leave);
  return (night: number) => { evening = night > .5; };
}

export default [
  {
    name: 'Greektown', lat: 42.335107, lon: -83.0421024, look: 330,
    frontage: { width: 0, noParking: 38, free: [[-26, 0, 11], [-7, 0, 11], [12, 0, 11], [31, 0, 11]],
      lights: [-28, -13, 2, 17, 32, 47].flatMap(x => [-1, 1].map(s =>
        [x, 3.1, s * 5.8, 15, 8, 0, -s, 1, .63, .32])) },
    build: monroe,
    move(o, _, night) { shine(o, night, 5); flood(o, night, 0xffc49b, .42); },
    visit(o, _, night, x, z, world) {
      if (Math.hypot(x,z) < 95) (o.userData.diners ??= diners(o, world))(night);
      return false;
    },
  },
] satisfies Landmark[];
