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
  [-2.7,-8.7,4,1.6,.95], [-5,5.6,5,2.3,.85], [-.8,17.4,5,2,.48],
  [9,28.8,5.8,2.3,-.12], [9,45,6,2,.29], [31,49.8,10,2.4,.28], [61,44,7,2,1.14],
];

// Two small patterns wrap the curved stems and cups. The instance supplies the colour.
function pattern(flower: boolean) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
  canvas.width = canvas.height = 128;
  function oval(x: number, y: number, a: number, b: number, turn: number, colour: string) {
    g.fillStyle = colour;
    g.beginPath(); g.ellipse(x,y,a,b,turn,0,Math.PI*2); g.fill();
  }
  if (flower) {
    g.translate(64,64);
    for (let i = 0; i < 11; i++) {
      g.rotate(Math.PI*2/11);
      oval(28,0,21+i%4,8+i%3,.08,i%2 ? '#eee' : '#fff');
    }
    oval(0,0,13,13,0,'#ef9b32');
  } else {
    g.fillStyle = '#c9c9c9'; g.fillRect(59,13,10,115);
    for (let i = 0; i < 5; i++) for (const side of [-1,1]) {
      const w = 12+Math.sin(i*.85)*12;
      oval(64+side*w,23+i*19+side*3,w+6,8-i*.5,-side*.49,i%2 ? '#dcdcdc' : '#fff');
      oval(64+side*w,23+i*19+side*3,w+3,1,-side*.49,'#bbb');
    }
    oval(64,15,10,14,.05,'#fff');
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// One tuft and one spray, repeated at different scales. Roots follow the ground.
function sprig(flower: boolean, n: number) {
  const p: number[] = [], colours: number[] = [], faces: number[] = [], uv: number[] = [];
  function point(x: number, y: number, z: number, light: number, u = 0, v = 0) {
    p.push(x,y,z); colours.push(light,light,light);
    uv.push(.5+.5*u,.5+.5*v);
    return p.length/3-1;
  }
  if (flower) for (let j = 0; j < 3; j++) {
    const x = .39*Math.cos(j*2.1), z = .39*Math.sin(j*2.1), y = 1.15 - j*.13, r = .21-j*.025;
    const foot = point(0,0,0,.12), stem = point(x,y,z,.45);
    faces.push(foot,stem,point(x+.018,y,z,.45), foot,stem,point(x,y,z+.018,.45));
    const heart = point(x,y,z,.72);
    for (let i = 0; i < 6; i++) {
      const u = Math.cos(i*Math.PI/3), v = Math.sin(i*Math.PI/3);
      point(x+r*u,y+.055-.23*(x*u+z*v),z+r*v,1.5,u,v);
      faces.push(heart,heart+1+(i+1)%6,heart+1+i);
    }
  } else for (let i = 0; i < 8; i++) {
    // Shared vertices smooth the bend from the dark base to the drooping tip.
    const c = Math.cos(i*2.4), s = Math.sin(i*2.4), h = .49+i*.057, w = 1.36-h*.9, d = .23+i%3*.048;
    const blade = (t: number, y: number, side: number, light: number) => point(c*w*t-s*side*d,h*y,s*w*t+c*side*d,light,side,t*2-1);
    const root = blade(0,-.2,0,.22), a = blade(.28,.72,1,.85), b = blade(.28,.72,-1,.94);
    const l = blade(.68,1,1,1.38), r = blade(.68,1,-1,1.16), tip = blade(1,.55+i*.07,0,1.03);
    faces.push(root,a,b, a,l,b, l,r,b, l,tip,r);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, map: pattern(flower), alphaTest: .34 }), n);
  m.count = 0;
  return m;
}

function garden() {
  const counts = beds.map(([, , a, b]) => Math.ceil(15 + a*b*3.2)), total = counts.reduce((a,b) => a+b);
  const leaves = sprig(false, total), blooms = sprig(true, total), soil: number[] = [], shade: number[] = [];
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
    for (let i = 0; i < 28; i++) {
      soil.push(x,.15,z, ...at((i+1)*Math.PI/14,1,.035), ...at(i*Math.PI/14,1,.035));
      shade.push(.045,.029,.017, .098,.083,.039, .098,.083,.039);
    }
    // Taller clumps at the centre, short ones spilling over the edge.
    const n = counts[k];
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i+.4)/n), [u,,v] = at(i*2.4, r*.94, 0);
      const h = (.48 + rand(i,1)*.6) * (1.08 - r*.61), w = (.51 + rand(i,2)*.27) * (1.12 - .24*r);
      matrix.makeRotationY(rand(i,5)*6.28).scale(scale.set(w,h,w*(.66+rand(i,6)*.54))).setPosition(u,0,v);
      leaves.setMatrixAt(leaves.count,matrix);
      leaves.setColorAt(leaves.count++,tint.setHex(herbs[(k + Math.floor(rand(i,3)*3)) % herbs.length]));
      if (rand(i,4) < .34) continue;
      blooms.setMatrixAt(blooms.count,matrix);
      blooms.setColorAt(blooms.count++,tint.setHex(flowers[(k + (u < x ? 0 : 1)) % flowers.length]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(soil, 3));
  // The snow shader settles on upward faces of vertex-coloured landmarks.
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.computeVertexNormals();
  return group(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true })), leaves, blooms);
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
    // The perennials sleep under the snow. Only the mounds of the beds show.
    o.children[1].visible = o.children[2].visible = !world.region.snow;
    return false;
  },
}] satisfies Landmark[];
