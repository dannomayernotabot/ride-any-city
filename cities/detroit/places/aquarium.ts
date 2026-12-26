import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lathe, lights, made, ngon, plate, prism, rect, rod, shine, type Parts } from '../../../src/landmarks/kit';

const brick = 0x8c503b, trim = 0xe2d4b6, copper = 0x71a48e, stone = 0xab9a78, bronze = 0x4b7464, gold = 0xb89659;
const block = (w: number,h: number,d: number,x: number,y: number,z: number,c: number) => dye(box(w,h,d,x,y,z),c);
const front = -39, spring = 3.82;
const sides = [-1,1];

function nameplate() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 768; c.height = 112;
  g.font = 'bold 88px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = 'white';
  g.letterSpacing = '13px'; g.fillText('AQUARIUM',389,88,710);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.94,.54).rotateY(Math.PI).translate(0,6.02,front-1.29),
    new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(c),alphaTest:.35,color:0xffefb6,emissive:0x725632}));
  mesh.userData.ownMap = true;
  return mesh;
}

function aquarium() {
  const wall: Parts = [], blocks: Parts = [], glass: Parts = [], metal: Parts = [], green: Parts = [], glow: Parts = [], shrubs: Parts = [];
  // The two long galleries meet under an octagonal roof. A raised vent lets light into the middle.
  function wing(x: number,z: number,w: number,d: number,h: number,top: number) {
    wall.push(block(w,h-1,d,x,(h+1)/2,z,brick));
    blocks.push(block(w+.12,2.1,d+.12,x,.04,z,stone),block(w+.24,.17,d+.24,x,1.18,z,trim),
      block(w+.23,.28,d+.23,x,h,z,stone),block(w+.58,.17,d+.58,x,h+.22,z,trim));
    green.push(prism(rect(w+.56,d+.56,x,z),h+.31,top,copper,rect(Math.max(.12,w-d),Math.max(.12,d-w),x,z)));
  }
  wing(0,-21.8,13,18.2,5.4,7.7);
  wing(0,14,13.2,18.3,5.4,7.7);
  wing(11.83,-4,5.3,13.7,5.4,7.25);
  wing(.6,28.3,23,10.5,6,8.4);
  wing(.4,36,16,5.65,5.4,6.75);
  const oct = (r: number) => ngon(r,8,Math.PI/8,0,-4);
  wall.push(prism(oct(10),-.9,7.6,brick));
  blocks.push(prism(oct(10.28),7.4,7.7,trim),prism(oct(10.13),-.95,1.18,stone));
  green.push(prism(oct(10.38),7.7,11.05,0x435c51,oct(3.38)),prism(oct(3.9),12,13.48,0x45574e,oct(.24)));
  glass.push(prism(oct(3.38),11.05,12,0x659598));
  for (let j = 0; j < 24; j++) metal.push(block(.13,1.1,.13,0,11.53,3.24,trim).rotateY(j*Math.PI/12).translate(0,0,-4));

  // Carry the gallery bays around the service wings and the rear facing the drive.
  const pane = block(.12,1.95,1.85,0,3.25,0,0x36575b);
  const sill = join([block(.44,.13,2.2,0,2.25,0,trim),block(.3,.25,2.08,0,4.34,0,stone)]);
  const sash = join([block(.17,.09,1.94,0,3.67,0,gold),...[-.93,0,.93].map(z => block(.19,2,.087,0,3.26,z,gold))]);
  function bay(x: number,z: number,rear = false) {
    const set = (g: THREE.BufferGeometry) => g.clone().rotateY(rear ? Math.PI/2 : 0).translate(x,0,z);
    glass.push(set(pane)); blocks.push(set(sill)); metal.push(set(sash));
  }
  for (const x of [-5.8,-2.7,.4,3.5,6.6]) bay(x,38.825,true);
  for (const z of [-4.95,-1.94,1.07]) bay(14.48,z);

  // A loading dock terminates the paved spur on the east side.
  const dock = -8.51;
  blocks.push(block(.43,.26,3.36,14.53,4.34,dock,trim),block(.62,.22,3.26,14.57,1.19,dock,stone));
  metal.push(block(.16,3.02,2.8,14.47,2.74,dock,0x24352e));
  for (let i = 0; i < 8; i++) metal.push(block(.11,.345,2.7,14.57,1.48+i*.365,dock,bronze));
  for (const s of sides) {
    metal.push(block(.19,3,.14,14.58,2.76,dock+s*1.4,0x345047),
      block(.26,.57,.28,14.8,.96,dock+s*1.28,0x292727));
    glass.push(block(.075,.25,1.08,14.63,3.305,dock+s*.64,0x24383b));
    for (const z of [25.05,28.3,31.55]) bay(.6+s*11.5,z);
    bay(.4+s*8,36);
  }

  // Quoins, a high belt of limestone and the standing seams of the copper hip.
  wing(0,-34.8,14.5,8.4,6.29,8.23);
  for (const s of sides) {
    for (let i = 0; i < 11; i++) {
      const w = i%2 ? .48 : .72;
      blocks.push(block(w,.438,w,s*(7.3-w/2),1.49+i*.445,front+w/2-.056,trim));
    }
    for (let i = 0; i <= 8; i++) {
      const x = 7.51*i/8*s;
      green.push(dye(bar([x,6.62,front-.25],[Math.max(-3.05,Math.min(3.05,x)),8.24,-34.8],.043,.043,4),0x3b756d));
    }
    for (const z of [-28.8,-25.6,-22.4,-19.2,-16,7.6,10.7,13.8,16.9,20]) bay(s*(z<0 ? 6.5 : 6.6),z);
    const x = 4.47*s;
    for (const [y,h,w] of [[3.66,2.37,2.71],[.73,.87,1.83]]) {
      glass.push(block(w,h,.11,x,y,front-.03,0x36595b));
      blocks.push(block(w+.36,.15,.38,x,y-h/2-.07,front-.09,trim),block(w+.3,.13,.21,x,y+h/2+.08,front,stone));
      for (const u of [-.5,-.27,0,.27,.5]) metal.push(block(.062,h+.1,.156,x+u*w,y,front-.096,gold));
      for (const v of [-.5,.24,.5]) metal.push(block(w+.14,.074,.162,x,y+v*h,front-.098,gold));
    }
  }

  // Deep round portal with separate voussoirs. A shell and a few curled leaves stand in for the relief.
  const arc = (r: number,R: number,a: number,b: number,z: number,d: number,c: number,y = spring) => {
    const s = new THREE.Shape();
    s.absarc(0,0,r,a,b,false); s.absarc(0,0,R,b,a,true);
    return plate(s,d,front-z,c,b-a<.4 ? 2 : 16).translate(0,y,0);
  };
  const doors = new THREE.Shape();
  doors.absarc(0,spring,1.23,0,Math.PI,false); doors.lineTo(-1.23,.46); doors.lineTo(1.23,.46);
  glass.push(plate(doors,.12,front-.17,0x204850));
  for (const x of [-1.18,0,1.18]) metal.push(block(.078,x ? 3.12 : 4.32,.13,x,x ? 2.25 : 2.85,front-.21,0x8f7953));
  for (const y of [.78,1.66,3.01,3.81]) metal.push(block(2.4,.08,.14,0,y,front-.21,0xb5a681));
  for (let j = 0; j < 5; j++) blocks.push(block(3.15,.33,2.34-.36*j,0,.14*j+.04,front-1.15+.18*j,trim));
  green.push(arc(1.22,1.85,0,Math.PI,1.14,1.16,bronze),arc(1.74,1.85,0,Math.PI,1.35,.23,copper));
  for (let i = 0; i < 15; i++) green.push(arc(1.22,i===7 ? 1.91 : 1.75,i*Math.PI/15+.007,(i+1)*Math.PI/15-.007,
    i===7 ? 1.55 : 1.3,.22,i%2 ? 0x498373 : 0x639884));
  for (const s of sides) {
    const x = s*1.96;
    green.push(block(.95,3.2,1.15,s*1.69,2.31,front-.56,bronze),block(.87,1.52,1.13,x,5.14,front-.56,bronze));
    blocks.push(block(1.15,1.02,1.58,x,.49,front-.73,stone),block(1.24,.15,1.61,x,1.04,front-.75,trim));
    const shaft = lathe([[.42,1.08],[.49,1.19],[.39,1.38],[.37,5.12],[.5,5.43],[.49,5.64]],0x46806b,20);
    green.push(shaft.translate(x,0,front-1.08));
    for (let i = 0; i < 12; i++) {
      const a = i*Math.PI/11;
      green.push(dye(rod(.041,.03,3.88,x+.39*Math.cos(a),1.35,front-1.09-.39*Math.sin(a),5),0x79a489));
    }
    for (let i = 0; i < 6; i++) green.push(dye(rod(.443,.46,.15,x,1.44+.67*i,front-1.08,20),0x73a38b));
    for (const [y,w,h] of [[5.57,1,.18],[5.98,.79,.72],[6.33,.98,.13],[6.53,1.18,.21]])
      green.push(block(w,h,1.52,x,y,front-.84,copper));
    glow.push(block(.19,.37,.18,s*1.08,3.37,front-.67,0xffdfa3));
    for (const y of [3.16,3.58]) metal.push(block(.32,.06,.25,s*1.16,y,front-.67,gold));
    metal.push(block(.055,.48,.11,s*.16,1.67,front-.32,gold));
  }
  const crown = new THREE.Shape();
  crown.absarc(0,4.41,3.36,.69,Math.PI-.69,false);
  green.push(block(3.5,.83,1.26,0,5.96,front-.63,bronze),block(4.88,.2,1.49,0,6.49,front-.74,copper),
    plate(crown,1.21,front-1.2,bronze),arc(3.26,3.48,.8,Math.PI-.8,1.57,.56,copper,4.41));
  for (let j = -5; j <= 5; j++) green.push(dye(new THREE.SphereGeometry(1,8,5).scale(.19,.76,.24)
    .translate(0,.66,0).rotateZ(j*.232).translate(0,6.49,front-1.46),j%2 ? bronze : 0x81a990));
  green.push(dye(new THREE.SphereGeometry(.37,12,8).translate(0,6.57,front-1.62),0x487d67));

  green.push(lathe([[.37,7.68],[.34,7.86],[.18,7.99],[.25,8.16],[.18,8.33],[.01,8.59]],bronze,16).translate(0,0,front-1.19));
  for (const s of sides) for (const x of [1.96,2.48])
    green.push(dye(new THREE.SphereGeometry(.22,8,6).scale(1,1.46,1).translate(s*x,6.65,front-1.22),copper));

  // Low planting inside the walk and the two clipped bushes by the steps.
  const sprays: Parts = [];
  for (let i = 0; i < 30; i++) {
    const a = i*2.4, r = .62*Math.sin(i*7), x = r*Math.cos(a), z = r*Math.sin(a), y = .54+.21*Math.cos(4*i)-.38*r*r;
    sprays.push(dye(new THREE.IcosahedronGeometry(.265).translate(x,y,z),0x304924));
    const pos: number[] = [];
    for (let j = 0; j < 51; j++) {
      const angle = j*2.4+i, c = Math.cos(angle), s = Math.sin(angle), h = (j-25)*.008;
      const d = Math.sqrt(.044-h*h), u = x+d*c, v = z+d*s, m = y+h;
      const p = u+.102*c, q = v+.102*s, w = .06+.016*Math.sin(j), lift = .055+h*.33;
      pos.push(u,m,v, p-w*s,m+lift,q+w*c, p+w*s,m+lift*.6,q-w*c,
        p-w*s,m+lift,q+w*c, p+.056*c,m+lift*1.6,q+.056*s, p+w*s,m+lift*.6,q-w*c);
    }
    const tips = new THREE.BufferGeometry();
    tips.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    tips.computeVertexNormals();
    sprays.push(dye(tips,[0x6b8236,0x52732e,0x3f6127][i%3]));
  }
  const bush = join(sprays), edging: Parts = [];
  for (let i = 0; i < 14; i++) {
    const h = .15+.06*Math.sin(i*7);
    edging.push(dye(new THREE.OctahedronGeometry(1).scale(.036,h,.018).translate(0,h,0)
      .rotateX(.35+i*.065).rotateY(i*2.4),i%2 ? 0x84996b : 0xa1ad79));
  }
  const tuft = join(edging);
  for (const s of sides) {
    // The clipped crowns grow from fans of woody stems in a shared bed.
    shrubs.push(block(4.7,.38,1.72,s*4.88,-.14,front-.86,0x403126));
    for (let j = 0; j < 17; j++) shrubs.push(tuft.clone().rotateY(j).scale(.79,.8+.25*Math.sin(4*j),.79)
      .translate(s*(2.92+j*.24),.03,front-1.49+.08*Math.cos(j)));
    for (let i = 0; i < 4; i++) {
      const x = s*(i ? 3.22+i*1.05 : 3.33), z = front-(i ? .79 : 1.09), y = i ? .065 : 1.11;
      shrubs.push(bush.clone().rotateY(i*2+s).scale(i ? .8 : 1.2,i ? .75+.1*Math.sin(i*2) : 1.5,.72).translate(x,y,z));
      for (let j = 0; j < 7; j++) {
        const u = Math.cos(j*2.4+i), v = Math.sin(j*2.4+i);
        shrubs.push(dye(bar([x+.06*u,-.2,z+.06*v],[x+.39*u,y+.51,z+.24*v],.049,.018,5),0x624834));
      }
    }
  }
  const windows = new THREE.Mesh(join(glass),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.21,metalness:.65,emissive:0xe8b462}));
  windows.receiveShadow = true;
  return group(made(wall,'brick'),made(blocks,'ashlar'),windows,made(metal,'paint'),made(green,'copper'),
    made(shrubs,'grass'),lights(glow,0xffbd60),nameplate());
}

export default [
  {
    name: 'Belle Isle Aquarium', lat: 42.3363056, lon: -82.9851841, look: 342.3, clear: 12,
    frontage: { width: 0, noParking: 0, level: [0,0,9,41], free: [[0,-42,9]],
      lights: [-2,2].map(x => [x,4,-41,36,10,0,-1,1,.8,.52]) },
    body: [rect(13.2,77),rect(14.5,8.4,0,-34.8),rect(18.6,18,0,-4),rect(5.3,14,11.9,-4),
      rect(23,10.5,.6,28.3),rect(16,5.4,.4,36.1),rect(4.6,1.3,0,-39.6)],
    build: aquarium,
    move(o, _time, night) {
      flood(o,night,0xffe7c7,.35,7); shine(o,night,1.6);
      ((o.children[2] as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = night*.05;
    },
  },
] satisfies Landmark[];
