import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lights, made, plate, rod, shine, type Parts, type P3 } from '../../../src/landmarks/kit';
import { Act, dress, type Dress } from '../../../src/scene/people';

const iron = 0x283134, cream = 0xf3dfbd, navy = 0x253e69, wine = 0x76242a, sand = 0xcfb598;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);

// Three tall sashes between piers. Segmental heads on the corner, a lighter
// surround and a stepped parapet over the confectioners farther along.
const bay = 2.378;
function south(brick: Parts, stone: Parts, wire: Parts) {
  const arch = new THREE.Shape();
  arch.moveTo(-.72, -.12); arch.quadraticCurveTo(0, .22, .72, -.12);
  arch.lineTo(.72, .12); arch.quadraticCurveTo(0, .5, -.72, .12);
  arch.closePath();
  for (const [first, count, red, trim] of [[0, 9, 0x99513a, 0x435049], [9, 9, 0x864433, sand]]) {
    const width = count * bay, mid = -37.18 + (first + count / 2) * bay;
    const place = (parts: Parts, g: THREE.BufferGeometry, u = 0, y = 0) =>
      parts.push(g.translate(u, y, 0).rotateY(-.014).translate(mid, 0, 7.42 + mid * .014));
    const head = join([plate(arch, .24, -.24, trim, 5),
      block(.17,.32,.33,0,.15,-.13,sand), ...[-1,1].map(k => block(.16,.26,.29,k*.63,.03,-.12,sand))]);
    const casing = join([block(1.34,.135,.36,0,-2.47,-.1,trim),
      ...[-1,1].map(k => block(.088,2.47,.21,k*.53,-1.22,-.08,trim))]);
    const post = join([block(.44,8.67,.34,0,8.18,-.06,red), block(.65,.35,.44,0,12.35,-.08,red)]);
    for (let i = 0; i < count; i++) {
      const u = (i - count / 2) * bay;
      if (!(i % 3)) place(brick, post.clone(), u + (first + i ? 0 : .25));
      for (const y of [7.57,11.7]) {
        place(stone, head.clone(), u + bay / 2, y);
        place(wire, casing.clone(), u + bay / 2, y);
      }
    }
    for (const y of [4.98,9.11]) place(stone, block(width,.095,.29,0,y,-.05,sand));
    place(brick, block(width,.66,.56,0,12.54,.06,red));
    place(stone, block(width,.13,.69,0,12.93,.06,trim));
    if (first) {
      place(brick, block(3*bay,.82,.58,0,13.23,.06,red));
      place(stone, block(3*bay+.19,.14,.78,0,13.68,.06,sand));
      for (let i = -14; i <= 14; i++) place(stone, block(.27,.29,.38,i*.715,12.62,-.15,sand));
    }
  }
}

// Local x follows Monroe east from Beaubien. The south wall recedes a little at each bay.
function monroe() {
  const paint: Parts = [], wire: Parts = [], bulbs: Parts = [], brick: Parts = [], stone: Parts = [];
  south(brick, stone, wire);
  const bulb = dye(new THREE.OctahedronGeometry(.088, 1).scale(1, 1.36, 1), 0xffeab6);
  const socket = block(.055, .14, .055, 0, -.07, 0, iron);
  for (const [i, x] of [-32, -18.5, -12, -3, 7, 16, 26, 35, 45, 54].entries()) {
    const at = (t: number): P3 => [x + (i % 2 ? 1.3 : -1.3) * t, 6.9 - 4.9 * t * (1 - t), -7.85 + (15.52 + x * .012) * t];
    for (let k = 0; k < 10; k++) wire.push(dye(bar(at(k / 10), at((k + 1) / 10), .023, .023, 4), iron));
    for (let k = 1; k < 18; k++) {
      const [u, y, z] = at(k / 18);
      wire.push(socket.clone().translate(u, y, z));
      bulbs.push(bulb.clone().translate(u, y - .2, z));
    }
  }

  // The valance, piping and shade under the canvas read separately from a bike.
  function awning(x: number, z: number, w: number, c: number, stripes = 0, rise = .98) {
    const side = Math.sign(z), y = 2.77 - x * .002, pitch = Math.atan2(rise, 1.56);
    const cloth = (u: number, width: number, tone: number) => {
      paint.push(block(width, .06, Math.hypot(1.56, rise), 0, 0, 0, tone).rotateX(-side * pitch).translate(u, y + rise / 2, z - side * .62),
        block(width, .3, .06, u, y - .13, z - side * 1.39, tone));
    };
    const n = stripes || 1;
    for (let i = 0; i < n; i++) cloth(x + ((i + .5) / n - .5) * w, w / n, stripes && i % 2 ? cream : c);
    paint.push(block(w, .044, .075, x, y - .27, z - side * 1.39, cream));
    for (let i = -1; i <= 1; i++) {
      const u = x + i * (w / 2 - .15);
      wire.push(block(.045, .045, 1.58, u, y - .03, z - side * .59, iron));
      bulbs.push(bulb.clone().translate(u, y - .11, z - side * .99));
    }
  }
  awning(-25, -7.45, 14.4, navy);
  awning(1.38, -7.2, 6.7, wine);
  awning(16.3, -7.55, 8.42, navy, 19, .41); // One canvas below the lettering across both doors.
  awning(26, -7.36, 6.3, 0x6d4536); // The next shop already has a canopy.
  awning(-8, 7.16, 9.5, 0x513c39, 19);
  awning(10, 7.72, 6.48, 0x284d44); awning(39, 7.66, 11.9, wine);

  // Shallow pediment, fluted uprights and urns over the blue canvas.
  const peak = new THREE.Shape();
  peak.moveTo(-5.6,0); peak.lineTo(0,1.62); peak.lineTo(5.6,0); peak.closePath();
  stone.push(plate(peak,.58,-7.92,0xdac5a6).translate(-25,7.93,0),
    block(15.2,.22,.76,-24.8,7.9,-7.52,sand));
  for (const k of [-1,1]) {
    stone.push(block(5.98,.15,.79,0,0,0,cream).rotateZ(-k*.28).translate(-25+k*2.8,8.8,-7.54),
      dye(rod(.22,.39,.56,-25+k*6.46,8,-7.61),sand), dye(rod(.39,.18,.29,-25+k*6.46,8.56,-7.61),cream));
  }
  for (let i = 0; i <= 5; i++) {
    const x = -32.35 + 3.044*i, z = -7.64 + .024*i;
    stone.push(block(.49,3.64,.42,x,5.88,z,sand), block(.72,.22,.6,x,7.61,z,cream),
      block(.62,.19,.56,x,4.17,z,cream));
    for (const k of [-1,0,1]) stone.push(block(.061,3.12,.12,x+.13*k,5.88,z+.19,0xead7ba));
  }

  // Pappy's has a stone base with inset lights and a pale frame around each upper sash.
  stone.push(block(12.62,1.15,.16,0,0,0,sand).rotateY(-.013).translate(-10.8,3.83,-7.37));
  for (let i = 0; i < 5; i++) {
    const x = -17.13 + (i + .5) * 2.53, z = -7.43 + (x + 10.8) * .013;
    for (const k of [-1, 1]) stone.push(block(.12,2.62,.15,x+k*.69,6.59,z,sand),
      block(.18,.17,.24,x+k*.57,5.07,z,sand));
    stone.push(block(1.51,.22,.2,x,7.99,z,sand),block(1.68,.14,.34,x,5.22,z,cream));
    if (i === 1 || i === 3) continue;
    stone.push(block(2.53,.57,.22,x,.43,z,sand));
    for (const k of [-1,1]) {
      const u = x + k * 1.05;
      stone.push(block(.44,4.23,.26,u,2.25,z,sand));
      if (Math.abs(u + 10.8) > 6) continue;
      wire.push(block(.26,.71,.14,u,2.53,z+.17,iron));
      for (const h of [2.34,2.53,2.72]) bulbs.push(block(.17,.15,.09,u,h,z+.24,cream));
    }
  }

  // Goose-neck lamps and blue pennants on brackets clear of the canopies.
  const arm = join([block(.16,.73,.16,0,0,0,iron), block(.07,.07,1.17,0,.28,.51,iron),
    dye(bar([0,-.28,0],[0,.28,.73],.032,.032,5),iron),
    dye(rod(.21,.07,.16,0,.1,1.06),iron), dye(rod(.11,.16,.09,0,-.24,1.06),iron)]);
  const globe = dye(new THREE.SphereGeometry(.164,8,6).scale(1,1.23,1),cream);
  for (const [x,z,banner] of [[-32.23,-7.52],[-17.3,-7.46,1],[-4.42,-7.32],[11.44,-7.14,1],[29.8,-7.4],
    [-30.04,6.95,1],[-15.77,7.16],[5.62,7.46],[32.68,7.87,1],[49.79,7.64]]) {
    const side = -Math.sign(z), y = 4.75 - x*.003;
    wire.push(arm.clone().rotateY(side < 0 ? Math.PI : 0).translate(x,y,z));
    bulbs.push(globe.clone().translate(x,y-.035,z+side*1.06));
    if (banner) {
      wire.push(block(.06,.06,1.24,x,y+1.96,z+side*.42,iron));
      paint.push(block(.045,1.39,.68,x,y+1.25,z+side*.59,0x265e9a));
      for (const h of [.68,.79,1.84]) paint.push(block(.053,.04,.69,x,y+h,z+side*.59,cream));
    }
  }

  // The south frontage has three bays per shop, with the door in the middle.
  for (const [first, count, c] of [[0, 9, 0x922524], [9, 6, 0x55332e], [15, 3, 0x244046]]) {
    const start = -37.18 + first * bay, x = start + count * bay / 2, z = 7.32 + x * .014;
    for (const [y, h, d, colour] of [[3.45,.55,.34,first ? c : iron],[3.85,.18,.54,c],[3.98,.08,.6,iron]]) {
      paint.push(block(bay * count, h, d, 0, 0, 0, colour).rotateY(-.014).translate(x, y, z));
    }
    const post = join([block(.23, 3.25, .38, 0, 1.79, 0, c), block(.35, .28, .42, 0, .28, 0, iron),
      block(.34, .14, .48, 0, 3.12, 0, c), block(.28, .08, .41, 0, 2.98, 0, cream)]);
    for (let i = 0; i < count; i++) {
      const u = start + i * bay, v = 7.26 + u * .014;
      if (i % 3) paint.push(post.clone().translate(u, 0, v));
      if (i % 3 !== 1) {
        paint.push(block(bay, .43, .32, 0, 0, 0, c).rotateY(-.014).translate(u + bay / 2, .44, v + bay * .007));
      }
      if (!first) paint.push(block(bay,.085,.24,u+bay/2,2.52,v,c),
        block(.074,.63,.17,u+bay/2,2.86,v,c));
      if (i % 3 === 0) {
        const pier = first + i ? u : u + .25;
        brick.push(block(.51,3.14,.46,pier,1.74,v+.042,0x834530));
        stone.push(block(.61,.26,.55,pier,.29,v,sand),block(.65,.23,.58,pier,3.13,v,sand));
        wire.push(block(.1, .1, .76, pier, 2.85, v - .37, iron), block(.3, .1, .3, pier, 2.76, v - .68, iron));
        bulbs.push(block(.19, .32, .19, pier, 2.55, v - .68, cream));
      }
    }
  }
  return group(made(paint, 'paint'), made(wire, 'copper'), made(brick, 'brick'), made(stone, 'stone'), lights(bulbs, 0xffcf82));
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
