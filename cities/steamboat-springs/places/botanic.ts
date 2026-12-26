import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { group, type P3 } from '../../../src/landmarks/kit';
import { hash } from '../../../src/shared/geo';

// East and south from the fork, long and short radii, turn. Leave the lawn north of the pond open.
const beds = [
  [5.4,.65,2.7,1.12,.31], [8.9,3.2,2.8,1.15,.93], [11.9,8.6,3.7,1.6,1.1],
  [14.4,14.7,4.3,1.6,1.45], [18,22.9,4.9,1.8,.88], [24,30.8,4.6,1.5,.48],
  [35.3,33.7,6,1.8,.09], [45,34,4.7,2.1,-.26], [52.6,24,6.9,2.3,1.55],
  [50.1,10.5,4.7,1.6,.93], [42.6,2.2,4.5,1.45,.45], [26.5,-5.5,5.1,1.6,-.22],
  [12.1,-6.6,2.8,1.55,.53], [6.3,-12.2,4.5,1.6,.88], [1.6,-25,5.6,2,1.3],
  [-9,-32,8,2,1.5], [8,-51.5,8.3,2.2,.08], [30,-33,5.9,2.7,.78],
  [-2.7,-8.7,4,1.6,.95], [-5,5.6,5,2.3,.85], [-1.4,15,5.5,2.2,.59],
  [4.8,32,7,2.8,-.38], [9,45,6,2,.29], [31,49.8,10,2.4,.28], [61,44,7,2,1.14],
];

// One tuft and one spray, repeated at different scales. Roots follow the ground.
function sprig(flower: boolean, n: number) {
  const p: number[] = [], colours: number[] = [];
  function tri(a: P3, b: P3, c: P3, low: number, high: number) {
    p.push(...a, ...b, ...c);
    colours.push(low,low,low, high,high,high, high,high,high);
  }
  if (flower) for (let j = 0; j < 3; j++) {
    const x = .49*Math.cos(j*2.1), z = .49*Math.sin(j*2.1), y = 1.11 - j*.16;
    const heart: P3 = [x,y,z];
    tri([0,0,0],heart,[x+.03,y,z+.02],.08,.36);
    for (let i = 0; i < 6; i++) {
      const t = i*Math.PI/3;
      const tip = (a: number): P3 => [x+.21*Math.cos(a),y+.034+.046*Math.sin(a),z+.21*Math.sin(a)];
      tri(heart,tip(t+.45),tip(t-.45),.48,1.4);
    }
  } else for (let i = 0; i < 12; i++) {
    const c = Math.cos(i*2.4), s = Math.sin(i*2.4), h = .53 + (i%5)*.107, w = 1.44 - h*.84;
    const leaf = (d: number): P3 => [c*w*.6-s*d,h*.83,s*w*.6+c*d];
    const a = leaf(.17), b = leaf(-.17);
    tri([0,-.12,0],a,b,.24,.64);
    tri([c*w,h-(i%3)*.1,s*w],b,a,1.32,.66);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), n);
  m.count = 0;
  return m;
}

function garden() {
  const counts = beds.map(([, , a, b]) => Math.ceil(15 + a*b*3.2)), total = counts.reduce((a,b) => a+b);
  const leaves = sprig(false, total), blooms = sprig(true, total), soil: number[] = [];
  const herbs = [0x84964d,0x4b743c,0x91a668,0x67874a,0x8fa273,0x536942];
  const flowers = [0xbb91e8,0xffbd40,0xe6567a,0xffefbd,0x9799ed,0xff8441];
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), tint = new THREE.Color();
  for (const [k, [x,z,a,b,turn]] of beds.entries()) {
    const c = Math.cos(turn), s = Math.sin(turn), rand = (i: number, j: number) => hash(k + 1, i, j);
    function at(t: number, r: number, h: number): P3 {
      r *= .94 + .11 * Math.sin(3*t+k) + .075 * Math.cos(5*t-k);
      const u = a * Math.cos(t) * r, v = b * Math.sin(t) * r;
      return [x + u*c - v*s, h, z + u*s + v*c];
    }
    for (let i = 0; i < 28; i++) soil.push(x,.15,z, ...at((i+1)*Math.PI/14,1,.035), ...at(i*Math.PI/14,1,.035));
    // Taller clumps at the centre, short ones spilling over the edge.
    const n = counts[k];
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i+.4)/n), [u,,v] = at(i*2.4, r*.94, 0);
      const h = (.48 + rand(i,1)*.6) * (1.08 - r*.61), w = .33 + rand(i,2)*.35;
      matrix.makeRotationY(i*1.23).scale(scale.set(w,h,w)).setPosition(u,0,v);
      leaves.setMatrixAt(leaves.count,matrix);
      leaves.setColorAt(leaves.count++,tint.setHex(herbs[(k + Math.floor(rand(i,3)*3)) % herbs.length]));
      if (rand(i,4) < .34) continue;
      blooms.setMatrixAt(blooms.count,matrix);
      blooms.setColorAt(blooms.count++,tint.setHex(flowers[(k + (u < x ? 0 : 1)) % flowers.length]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(soil, 3));
  g.computeVertexNormals();
  return group(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x53402f })), leaves, blooms);
}

export default [{
  name: 'Yampa River Botanic Park', lat: 40.469539, lon: -106.82913, build: garden,
  fit(o, land) {
    const g = (o.children[0] as THREE.Mesh).geometry, p = g.attributes.position;
    const height = (x: number, z: number) => (land(o.position.x+x, o.position.z+z) ?? o.position.y) - o.position.y;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i),p.getZ(i)) + (i%3 ? .035 : .15));
    p.needsUpdate = true;
    g.computeBoundingSphere();
    for (const m of o.children.slice(1) as THREE.InstancedMesh[]) {
      const a = m.instanceMatrix.array;
      for (let i = 12; i < m.count*16; i += 16) a[i+1] = height(a[i],a[i+2]) + .06;
      m.instanceMatrix.needsUpdate = true; m.boundingSphere = null;
    }
  },
  visit(o, _t, _night, _x, _z, world) {
    o.children[2].visible = !world.region.snow;
    return false;
  },
}] satisfies Landmark[];
