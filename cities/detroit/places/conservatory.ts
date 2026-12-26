import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, flood, group, join, lathe, made, ngon, prism, rect, rod, type P2, type P3, type Parts } from '../../../src/landmarks/kit';

const white = 0xf5f3e9, seam = 0xa9b3af, tau = Math.PI * 2;
const beam = dye(box(1,1,1,0,0,0),white);
const block = (w: number, h: number, d: number, x: number, y: number, z: number, c = white) =>
  c === white ? beam.clone().scale(w,h,d).translate(x,y,z) : dye(box(w,h,d,x,y,z),c);
const between = (a: P3, b: P3, t: number): P3 =>
  [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];

// Cut all the panes and their glazing bars together. The narrow bars share an edge with the glass.
class Sheets {
  points: P3[] = []; colours: number[] = [];
  face(a: P3, b: P3, c: P3, d: P3, colour: number) {
    this.points.push(a,b,c,d);
    this.colours.push(colour);
  }
  geometry() {
    // Each quad gets one paint sample and one normal, perpendicular to both diagonals.
    const g = new THREE.BufferGeometry(), palette = new Map<number, Float32Array>();
    const pos = new Float32Array(this.colours.length*18), rgb = new Float32Array(pos.length), normal = new Float32Array(pos.length);
    for (let i = 0; i < this.colours.length; i++) {
      const k = i*18, colour = this.colours[i];
      let tint = palette.get(colour);
      if (!tint) {
        const paint = new THREE.Color(colour);
        palette.set(colour,tint = new Float32Array(18));
        for (let j = 0; j < 18; j += 3) paint.toArray(tint,j);
      }
      rgb.set(tint,k);
      const a = this.points[4*i], b = this.points[4*i+1], c = this.points[4*i+2], d = this.points[4*i+3];
      const x = c[0]-a[0], y = c[1]-a[1], z = c[2]-a[2], u = d[0]-b[0], v = d[1]-b[1], w = d[2]-b[2];
      const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u, len = Math.sqrt(nx*nx+ny*ny+nz*nz) || 1;
      for (let j = 0; j < 3; j++) {
        pos[k+j] = a[j]; pos[k+3+j] = pos[k+9+j] = b[j];
        pos[k+6+j] = pos[k+15+j] = d[j]; pos[k+12+j] = c[j];
      }
      for (let j = k; j < k+18; j += 3) {
        normal[j] = nx/len; normal[j+1] = ny/len; normal[j+2] = nz/len;
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos,3));
    g.setAttribute('color', new THREE.BufferAttribute(rgb,3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal,3));
    return g;
  }
}

function glasshouse() {
  const panes = new Sheets(), bars = new Sheets(), leaves = new Sheets();
  const frame: Parts = [], base: Parts = [], plants: Parts = [];
  let seed = 1904;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function grid(n: number, rows: P2[], at: (t: number, r: number, y: number) => P3, major = 4) {
    const rings = rows.map(([r,y]) => Array.from({length:n+1}, (_,i) => at(i/n,r,y)));
    for (let k = 1; k < rows.length; k++) for (let i = 0; i < n; i++) {
      const a = rings[k-1][i], b = rings[k-1][i+1], c = rings[k][i+1], d = rings[k][i];
      const w = i % major ? .074 : .195, v = k === 1 || k === 4 ? .083 : .033;
      const l = between(a,b,w), u = between(d,c,w), p = between(l,u,v), q = between(b,c,v);
      bars.face(a,l,u,d, i % major ? 0xedece4 : white);
      bars.face(l,b,q,p,k % 3 ? seam : white);
      panes.face(p,q,c,u,[0x2e4149,0x506a73,0x273d43,0x43565a][Math.floor(rand()*4)]);
    }
  }

  // Palm House. The ribs rise straight from the sill before curving into the lantern.
  const dome: P2[] = [[11,.72],[11,2.7],[11,4.65],[11,5.93],[11,6.72]];
  for (let i = 1; i <= 14; i++) {
    const a = i * 1.258 / 14;
    dome.push([11*Math.cos(a),6.72+10.85*Math.sin(a)]);
  }
  const round = (t: number, r: number, y: number): P3 => [r*Math.sin(t*tau),y,r*Math.cos(t*tau)];
  grid(100,dome,round,5);
  grid(32,[[3.38,17],[3.38,18.35],[.27,20.18]],round);
  base.push(prism(ngon(11.12,64),-1,.76,0xb9ac99));
  for (const [y,r,h] of [[.78,11.2,.16],[5.86,11.14,.18],[6.71,11.24,.24],[17,3.63,.25],[18.34,3.63,.17]]) {
    frame.push(lathe([[r-.32,y-h],[r,y-h],[r,y],[r-.32,y]],white,80));
  }
  frame.push(dye(rod(.27,.12,.42,0,20.12),seam),dye(rod(.066,.018,2.85,0,20.45),white));
  for (let i = 0; i < 20; i++) frame.push(block(.14,5.95,.23,0,3.74,11).rotateY(i*tau/20));

  // Each cross wing ends in a higher barrel vault with a roof vent, then a short hipped bay.
  function house(x: number, z: number, width: number, length: number, cross = false, tall = false, hip = 0) {
    const w = width/2, d = length/2, e = tall ? 3.92 : 2.86;
    const point = (a: number, y: number, b: number): P3 => cross ? [x+b,y,z-a] : [x+a,y,z+b];
    const place = (g: THREE.BufferGeometry) => g.rotateY(cross ? Math.PI/2 : 0).translate(x,0,z);
    const section: P2[] = [[w,.63],[w,1.47],[w,e-.85],[w,e]];
    for (let j = 1; j <= 7; j++) {
      const a = j * (Math.PI/2-.012)/7;
      section.push([w*Math.cos(a), e + (tall ? 4.07 : 3.36)*Math.sin(a)]);
    }
    const end = (r: number) => d - hip * (1-r/w);
    for (const s of [-1,1]) {
      grid(Math.round(length/.64),section,(t,r,y) => point(s*r,y,(2*t-1)*end(r)));
      // Leave the passages between houses open.
      if (tall || (hip && s*x>0) || (cross && !x))
        grid(14,section,(t,r,y) => point((2*t-1)*r,y,s*end(r)));
      frame.push(place(block(.15,.18,length+.12,w*s,e,0)),place(block(width,.17,.14,0,e,s*d)));
      for (let j = 0; j <= 4; j++) frame.push(place(block(.11,e-.61,.14,s*w,(e+.61)/2,d*(j/2-1))));
    }
    base.push(place(block(width+.14,1.7,length+.14,0,-.19,0,0xa39685)));
    frame.push(place(block(width+.22,.13,length+.22,0,.68,0)));
    const h = section[10][1];
    if (tall) {
      for (const s of [-1,1]) {
        grid(14,[[1.12,h-.27],[1.12,h+.56]],(t,r,y) => point(s*r,y,(2*t-1)*(d-1.1)));
        grid(4,[[1.12,h-.27],[1.12,h+.56]],(t,r,y) => point((2*t-1)*r,y,s*(d-1.1)));
      }
      frame.push(place(block(2.46,.15,length-1.98,0,h-.08,0)),
        place(prism(rect(2.57,length-1.86),h+.53,h+1.04,0xb2c0bc,rect(.11,length-3.3))));
    } else frame.push(place(block(.2,.18,length-2*hip+.12,0,h,0)));
  }
  for (const s of [-1,1]) {
    house(18*s,0,9.9,16.2,true);
    house(31*s,0,9.84,12.8,false,true);
    house(38.55*s,0,9.68,5.5,true,false,2.5);
  }
  house(0,16.96,9.8,22.4,true);
  house(0,16.8,9.8,13.8);

  // The rounded vestibule steps forward from the drum. Keep the doors clear to the ground.
  const lobby: P2[] = [[-5.05,-9.7],[-5.05,-15.1],[-4.65,-16.13],[-3.8,-16.6],[3.8,-16.6],[4.65,-16.13],[5.05,-15.1],[5.05,-9.7]];
  for (let i = 1; i < lobby.length; i++) {
    const [x,z] = lobby[i-1], [a,b] = lobby[i];
    grid(i===4 ? 8 : i===1 || i===7 ? 5 : 1, [[0,.17],[0,1.08],[0,2.66],[0,3.8],[0,4.46]],
      (t,_,y) => [x+t*(a-x),y,z+t*(b-z)],2);
    frame.push(block(.145,4.42,.145,x,2.27,z));
  }
  frame.push(prism(lobby,4.36,4.58,white),prism(lobby,4.58,4.64,seam));
  base.push(prism(lobby,-1,.2,0x9f958a));
  for (const s of [-1,1]) {
    frame.push(block(.12,3,.12,s,1.63,-16.65),block(.04,.57,.07,s*.15,1.37,-16.69,0x695b44));
    base.push(block(3,.9,.43,s*2.65,.41,-16.44,0xc5af91));
  }
  for (const y of [.32,1.09,2.67,3.77]) frame.push(block(7.7,.098,.12,0,y,-16.62));

  // Backlit fronds seen through both skins of the glass.
  function palm(x: number, z: number, h: number) {
    plants.push(dye(rod(.035*h,.018*h,h,x,0,z),0x625238));
    for (let i = 0; i < 18; i++) {
      const a = i*2.4+x, c = Math.cos(a), s = Math.sin(a), lift = .18+.31*rand();
      const tip = (k: number, side: number): P3 => {
        const r = .37*k*h, w = side*h*.049*Math.sin(k*Math.PI);
        return [x+c*r-s*w, h*(1+lift*k-.42*k*k), z+s*r+c*w];
      };
      for (let j = 0; j < 5; j++) {
        const u = j/5, v = (j+1)/5;
        leaves.face(tip(u,-1),tip(v,-1),tip(v,1),tip(u,1),i%2 ? 0x41582a : 0x647434);
      }
    }
  }
  palm(-2,-1,13.6); palm(4,2,10); palm(3,-6,6.5);
  for (const s of [-1,1]) for (let j = 0; j < 6; j++) palm(s*(13+4.7*j),Math.sin(j)*2,j===4 ? 5.8 : 2.8+rand()*1.9);
  // A tapered leaf bends at its widest point. Fan them out from a common root.
  function blade(root: P3,a: number,r: number,w: number,h: number,colour: number,curl = 0) {
    const [x,y,z] = root, c = Math.cos(a), s = Math.sin(a), u = x+c*r*.44, v = z+s*r*.44, mid = y+h*.7+curl;
    leaves.face(root,[u-s*w,mid,v+c*w],[x+c*r,y+h,z+s*r],[u+s*w,mid-h*.1,v-c*w],colour);
  }
  for (let i = 0; i < 460; i++) {
    const x = 78*rand()-39, z = rand()*6-3, h = (.6+rand()*2.6)*(Math.abs(x)<8 ? 1.7 : 1);
    for (let j = 0; j < 4; j++) blade([x,.55,z],i+2.4*j,.56+.24*j,.18+.05*j,h*(1-.21*j),
      [0x345631,0x52692c,0x213d26,0x416533][(i+j)%4],h*j*.097);
  }

  const hedges: Parts = [];
  // Paired beds on either side of the lawn. The return at the end leaves room for the cross walk.
  for (const s of [-1,1]) {
    const bed = (x: number, z: number, w: number, d: number, h: number) => {
      plants.push(block(w-.1,h+.92,d-.1,s*x,(h-1.08)/2,z,0x233c1b));
      const shell = new THREE.BoxGeometry(w,h+.28,d,Math.round(w*1.5),1,Math.round(d*1.5))
        .translate(s*x,(h-.21)/2,z).toNonIndexed();
      const {uv,position:q,normal:n} = shell.attributes;
      for (let j = 0; j < q.count; j++) {
        if (q.getY(j)>0) {
          const u = q.getX(j), v = q.getZ(j);
          q.setXYZ(j,u+.029*Math.sin(v*7),h+.054*Math.sin(u*3+v*5),v+.035*Math.cos(u*8));
        }
        uv.setXY(j,n.getX(j) ? q.getZ(j) : q.getX(j),n.getY(j) ? q.getZ(j) : q.getY(j));
      }
      shell.computeVertexNormals();
      hedges.push(shell);
    };
    bed(4.8,-45,5.7,.88,.67); bed(7.6,-43,.88,4.8,.69); bed(11,-41.1,7.6,.88,.74);
    bed(14.5,-52,.97,21,.85); bed(21.8,-12,10.4,1.5,.59);
    for (let i = 0; i < 170; i++) {
      const x = s*(8.6+7.85*rand()), z = -12.45+2.45*rand(), h = .26+rand()*.26;
      leaves.face([x-.013,-.12,z],[x-.008,h,z],[x+.008,h,z],[x+.013,-.12,z],0x394c1e);
      leaves.face([x,-.12,z-.013],[x,h,z-.008],[x,h,z+.008],[x,-.12,z+.013],0x44672a);
      for (let j = 0; j < 3; j++) blade([x,-.04,z],i+j*2.4,.21,.068,h*(.84-.12*j),j ? 0x44672a : 0x758531);
      for (let j = 0; j < 5; j++) blade([x,h,z],i+j*tau/5,.089,.041,.04+.035*Math.sin(i+j),
        i%4 ? 0xe36029 : 0xf1bc42);
    }
  }
  // Small irregular leaves catch light across the clipped faces and break the top edge.
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
  canvas.width = canvas.height = 128;
  for (let i = 0; i < 1200; i++) {
    g.beginPath(); g.ellipse(128*rand(),128*rand(),2+rand()*3,1.8,rand()*tau,0,tau);
    g.fillStyle = ['#687d36','#435f26','#354c22','#516a2c'][i%4]; g.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  const hedge = new THREE.Mesh(join(hedges),new THREE.MeshStandardMaterial({map,alphaTest:.53,roughness:1}));
  hedge.userData.ownMap = hedge.castShadow = hedge.receiveShadow = true;
  const glass = new THREE.Mesh(panes.geometry(),new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.21, metalness:.51,
    transparent:true, opacity:.61, depthWrite:false, side:THREE.DoubleSide, emissive:0xffda9c, emissiveIntensity:0 }));
  glass.material.forceSinglePass = true;
  return group(made(base,'stone'),made([...frame,bars.geometry()],'paint'),made([...plants,leaves.geometry()],'grass'),glass,hedge);
}

export default [
  {
    name: 'Belle Isle Conservatory', lat: 42.3362496, lon: -82.9855809, look: 252.3, clear: 17,
    spots: [[-24,0,13],[24,0,13],[0,17,6]],
    frontage: { width: 0, noParking: 0, level: [0,-26,39,38],
      free: [[-30,-6,12],[30,-6,12],[0,-15,23],[0,-43,22],[0,-71,22],[0,-104,22],[0,-136,22]],
      lights: [-31,-5,5,31].map(x => [x,3.3,Math.abs(x)<10 ? -17 : -7,36,11,0,-1,1,.81,.52]) },
    body: [ngon(11,32),rect(10,7,0,-13),rect(52.4,9.9),rect(22.4,9.8,0,17),rect(9.8,14,0,16.8),
      ...[-1,1].flatMap(s => [rect(9.84,12.8,s*31),rect(5.5,9.68,s*38.55)])],
    build: glasshouse,
    move(o, _time, night) {
      flood(o.children[1],night,0xe3f0ff,.26,13);
      flood(o.children[2],night,0xffe6a1,.45,12);
      ((o.children[3] as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night*.062;
    },
  },
] satisfies Landmark[];
