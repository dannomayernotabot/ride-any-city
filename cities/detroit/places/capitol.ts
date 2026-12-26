import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lights, made, rect, rod, shine, type Parts, type P3 } from '../../../src/landmarks/kit';

// From the narrow end at Grand River towards State, in metres from the middle of the lawn.
const trees = [[-8,-31],[-10,-18],[2,-16],[-10,-6],[8,-5],[-10,6],[14,7],[-10,18],[19,18],[-5,28],[9,29],[24,31],[1,40]];
const posts = [[-11,-28],[-4,-28],[-9,-13],[3,-13],[-9,-1],[10,-1],[-9,11],[16,11],[-9,23],[22,23]];
const benches = [[-10,-33],[-10,-25],[-8,-8],[-8,1],[-8,10],[13,3],[13,12],[13,21]];
const tables = [[-1,-15],[5,-10],[9,0],[-5,17],[2,18],[6,19],[5,26],[18,25],[-7,-25],[-4,-23]];

const iron = 0x303734, cedar = 0xab6740, cream = 0xffdfa0;
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => dye(box(w, h, d, x, y, z), c);

// A spray of small leaves. The same cutout turns and tilts around the ends of the branches.
function canopy(wood: Parts, stone: Parts) {
  let seed = 731;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const leaf = document.createElement('canvas'), g = leaf.getContext('2d')!;
  leaf.width = leaf.height = 192;
  for (let i = 0; i < 390; i++) {
    const a = i * 2.4, r = Math.sqrt(rand()) * (76 + 11 * Math.sin(5 * a));
    g.fillStyle = ['#c9c9bc','#f4f5da','#94957e','#fff9df'][i % 4];
    g.beginPath(); g.ellipse(96 + r * Math.cos(a), 96 + r * Math.sin(a), 4 + rand() * 5, 3.4, a + rand(), 0, Math.PI * 2); g.fill();
  }
  const p: number[] = [], uv: number[] = [], rgb: number[] = [];
  function spray(x: number, y: number, z: number, a: number, r: number, color: THREE.Color) {
    const t = rand() * 1.8 - .9, c = Math.cos(a), s = Math.sin(a);
    for (const k of [0,1,2,2,3,0]) {
      const u = k === 1 || k === 2 ? 1 : -1, v = k < 2 ? -1 : 1;
      p.push(x + r * (u * c - t * v * s), y + r * v * .76, z + r * (u * s + t * v * c));
      uv.push((1 + u) / 2, (1 + v) / 2);
      const l = v > 0 ? 1.15 : .65;
      rgb.push(color.r * l, color.g * l, color.b * l);
    }
  }
  const bark = 0x534236, limbs = [dye(rod(.15, .055, 4.2, 0, 0, 0, 7), bark)];
  const tips: P3[] = [];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, r = i < 7 ? 1.6 : .8;
    const x = r * Math.cos(a), z = r * Math.sin(a), y = 3.7 + i * .29;
    const fork: P3 = [x * .52,y - 1,z * .52];
    limbs.push(dye(bar([0, 1.6 + .24 * i, 0], fork, .072, .048, 5), bark));
    for (const k of [-1,1]) {
      const tip: P3 = [x - .31 * k * z, y + k * .19, z + .31 * k * x];
      limbs.push(dye(bar(fork, tip, .048, .018, 4), bark)); tips.push(tip);
    }
  }
  const trunk = join(limbs), edge = join([block(1.57,.31,1.57,0,.15,0,0x797065),
    block(1.64,.12,1.64,0,.36,0,0xb1a48e),block(1.4,.06,1.4,0,.44,0,0x534532)]);
  trees.forEach(([x,z],i) => {
    const a = rand() * 6.28, k = .84 + rand() * .46, c = Math.cos(a), s = Math.sin(a);
    stone.push(edge.clone().translate(x,0,z));
    wood.push(trunk.clone().scale(k,k,k).rotateY(a).translate(x,0,z));
    const color = new THREE.Color([0x8d9b45,0xb07c32,0x799142,0x859c49,0xce8530][i % 5]);
    for (const [u,y,v] of tips) {
      const X = x + (u*c + v*s)*k, Z = z + (v*c - u*s)*k;
      for (let j = 0; j < 5; j++) spray(X + rand() - .5, y*k + rand() - .42, Z + rand() - .5,
        j * 1.87 + a, (.78 + rand() * .63) * k, color);
    }
    for (let j = 0; j < 18; j++) spray(x + .51*Math.cos(j),.61,z + .51*Math.sin(j),j,.37,new THREE.Color(j % 3 ? 0x55662c : 0xa1ad54));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({map: new THREE.CanvasTexture(leaf),
    vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .95}));
  mesh.castShadow = mesh.receiveShadow = mesh.userData.ownMap = true;
  return mesh;
}

function seating(wood: Parts, paint: Parts) {
  const boards: Parts = [], feet: Parts = [];
  for (let i = 0; i < 5; i++) {
    boards.push(block(.085,.055,2,i*.098-.196,.45,0,cedar));
    if (i < 4) boards.push(block(.055,.082,2,-.25-i*.018,.57+i*.095,0,cedar));
  }
  for (const z of [-.76,.76]) feet.push(block(.1,.45,.1,0,.21,z,iron),block(.54,.075,.07,0,.39,z,iron),
    block(.05,.52,.055,-.32,.65,z,iron), block(.5,.045,.05,-.03,.67,z,iron));
  const seat = join(boards), frame = join(feet);
  for (const [x,z] of benches) {
    wood.push(seat.clone().rotateY(x < 0 ? 0 : Math.PI).translate(x,0,z));
    paint.push(frame.clone().rotateY(x < 0 ? 0 : Math.PI).translate(x,0,z));
  }

  // Folding chairs, facing each other over little round café tables.
  const chair: Parts = [block(.4,.04,.43,0,.44,0,0xffffff),block(.42,.105,.035,0,.77,.2,0xffffff),block(.42,.09,.035,0,.64,.2,0xffffff)];
  for (const s of [-.18,.18]) for (const k of [-1,1]) chair.push(dye(bar([s,-.02,-.2*k],[s,k > 0 ? .8 : .46,.2*k],.019,.019,4),0xffffff));
  const cafe = join([dye(rod(.36,.36,.046,0,.715,0,16),0xffffff), dye(rod(.041,.035,.73),iron), dye(rod(.23,.2,.05),iron),
    join(chair).translate(0,0,.65), join(chair).rotateY(Math.PI).translate(0,0,-.65)]);
  tables.forEach(([x,z],i) => {
    const table = cafe.clone().rotateY(.7 + Math.sin(i * 5) * .6).translate(x,0,z);
    const c = new THREE.Color(i % 3 ? 0xb32e25 : 0x326067), attr = table.attributes.color;
    for (let j = 0; j < attr.count; j++) if (attr.getX(j) > .9) attr.setXYZ(j,c.r,c.g,c.b);
    paint.push(table);
  });
}

function park() {
  const wood: Parts = [], paint: Parts = [], stone: Parts = [], bulbs: Parts = [];
  const leaves = canopy(wood, stone);
  seating(wood, paint);
  const pole = join([dye(rod(.09,.06,4.9),iron), dye(rod(.19,.125,.68),iron), dye(rod(.09,.17,.16,0,4.34),iron), dye(rod(.2,.05,.16,0,4.84),iron)]);
  const globe = dye(rod(.13,.185,.37,0,4.49),cream), bulb = dye(new THREE.OctahedronGeometry(.085, 1).scale(1,1.32,1),cream);
  posts.forEach(([x,z],i) => {
    paint.push(pole.clone().translate(x,0,z)); bulbs.push(globe.clone().translate(x,0,z));
    if (i % 2) return;
    const w = posts[i+1][0] - x, at = (t: number): P3 => [x + w*t,4.35 - w*.18*t*(1-t),z];
    for (let j = 0; j < 10; j++) paint.push(dye(bar(at(j/10),at((j+1)/10),.019,.019,4),iron));
    for (let j = 1, n = Math.round(w/1.28); j < n; j++) {
      const [u,y] = at(j/n);
      paint.push(block(.05,.13,.05,u,y-.06,z,iron)); bulbs.push(bulb.clone().translate(u,y-.19,z));
    }
  });
  const o = group(made(wood,'wood'), made(paint,'paint'), made(stone,'stone'), leaves, lights(bulbs,cream));
  o.children.forEach(q => q.position.y = .19);
  return o;
}

export default [
  {
    name: 'Capitol Park', lat: 42.3330488, lon: -83.0495428,
    frontage: { width: 0, noParking: 0, level: [5, 4, 20, 41],
      lights: posts.map(([x,z]) => [x,4.3,z,34,12,0,0,1,.75,.44]) },
    body: [...trees.map(([x,z]) => rect(1.6, 1.6, x, z)), ...posts.map(([x,z]) => rect(.3, .3, x, z)),
      ...benches.map(([x,z]) => rect(.64, 2, x, z)), ...tables.map(([x,z]) => rect(1.75, 1.45, x, z))],
    build: park, move(o, _, night) { shine(o, night, 4); flood(o, night, 0xffc98d, .32); },
  },
] satisfies Landmark[];
