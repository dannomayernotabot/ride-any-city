import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, Facade, flood, group, join, lathe, lights, made, ngon, plate, prism, rect, rod, shine, type Parts } from '../../../src/landmarks/kit';

const white = 0xede8dd, marble = 0xd9d5cb, grey = 0xaaa397, iron = 0x292d37, brass = 0xa48455;
const sides = [-1,1], block = (x: number,y: number,z: number,w: number,h: number,d: number,c: number) => dye(box(w,h,d,x,y,z),c);
const step = 6.1, radius = 2.34, spring = 10.25;
function arch(r: number, outer: number, z: number, depth: number, c: number) {
  const s = new THREE.Shape();
  s.absarc(0,0,r,0,Math.PI,false);
  if (outer) s.absarc(0,0,outer,Math.PI,0,true);
  else { s.lineTo(-r,-8); s.lineTo(r,-8); }
  return plate(s,depth,z,c).translate(0,spring,0);
}
const moulding = join([arch(radius,2.57,-54.8,.95,white),arch(2.55,2.76,-54.66,.7,grey),
  arch(2.75,3.04,-54.85,.66,white),block(0,13.08,-54.64,.62,.77,.78,marble)]);
const column = join([dye(rod(.52,.44,6.94,0,2.65,-54.65,16),white),dye(rod(.46,.73,.58,0,9.49,-54.65,12),marble),
  ...[[2.48,1.37,.32],[2.73,1.21,.22],[9.54,1.04,.18],[10.08,1.45,.32]].map(([y,w,h])=>block(0,y,-54.65,w,h,w,white))]);

function inscription() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 1536; c.height = 96;
  g.font = 'bold 65px Georgia, serif'; g.textAlign = 'center';
  const text = 'THE DETROIT INSTITUTE OF ARTS';
  for (let i=0; i<text.length; i++) g.fillText(text[i],68+i*50,72);
  const map = new THREE.CanvasTexture(c);
  const o = new THREE.Mesh(new THREE.PlaneGeometry(15,.94).rotateY(Math.PI).translate(0,13.99,-54.46),
    new THREE.MeshStandardMaterial({map,alphaTest:.34,color:iron}));
  o.userData.ownMap = true;
  return o;
}

const mirrors = [[33.14,-83.45],[-35.1,-83.08]];
// Three courses of paving follow the fall of the plaza around each level rim.
function aprons() {
  const pieces: Parts = [];
  for (const [x,z] of mirrors) {
    for (let i=0; i<3; i++) {
      const r = 5.1+i*1.3;
      pieces.push(lathe([[r+1.3,0],[r,0]],[0x978c80,0xa49787,0x9f9283][i],64).translate(x,0,z));
    }
    pieces.push(lathe([[9.28,-.23],[9.25,-.03],[9.16,0],[9,0]],0x786e64,64).translate(x,0,z));
  }
  const mesh = made(pieces,'stone'), p = mesh.geometry.attributes.position;
  mesh.userData.offset = Float32Array.from({ length: p.count }, (_,i) => p.getY(i));
  return mesh;
}

// The street mesh cuts the water out a triangle at a time. Carry the coping
// over that rough edge and set each mirror of water just below its lip.
function pools(stone: Parts) {
  const y = .36, x = -.96, z = -83.4, water: Parts = [new THREE.PlaneGeometry(21.5,5.8).rotateX(-Math.PI/2).translate(x,y,z)];
  for (const s of sides) {
    stone.push(block(x,.1,z+s*3.47,24,.76,1.36,marble),block(x+s*11.32,.1,z,1.36,.76,5.58,marble));
    for (let i=-7;i<=7;i++) stone.push(block(x+1.5*i,.48,z+s*3.47,.016,.006,1.36,grey));
  }
  for (const [u,v] of mirrors) {
    stone.push(lathe([[5.27,-.4],[5.27,.37],[5.32,.4],[5.32,.45],[5.28,.48],[3.85,.48],[3.81,.44],[3.81,.19]],marble,64).translate(u,0,v));
    for (let i=0;i<24;i++) stone.push(block(0,.48,4.56,.016,.006,1.43,grey).rotateY(i*Math.PI/12).translate(u,0,v));
    water.push(new THREE.CircleGeometry(3.86,64).rotateX(-Math.PI/2).translate(u,y,v));
  }
  const m = new THREE.MeshStandardMaterial({color:0x416c72,roughness:.19,emissive:0x339bbd,emissiveIntensity:0});
  const surface = new THREE.Mesh(join(water),m), time = {value:0};
  m.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'varying vec2 p;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\np = position.xz;');
    shader.fragmentShader = 'varying vec2 p; uniform float seconds;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 q = p + .17*sin(2.1*p.yx + .47*seconds + sin(3.5*p));
      vec2 ripple = .05*sin(q*7.+seconds+sin(9.*p.yx-seconds))+.04*sin(19.*q.yx+seconds+sin(p*14.));
      normal = normalize(normal+mat3(viewMatrix)*vec3(ripple.x,.0,ripple.y));
      totalEmissiveRadiance *= .8+3.*ripple.y;`);
  };
  surface.userData.flow = (t: number, night: number) => { time.value = t; m.emissiveIntensity = night*.22; };
  surface.receiveShadow = true;
  return surface;
}

function institute() {
  const panes: Parts = [], stone: Parts = [], blocks: Parts = [], glass: Parts = [], gates: Parts = [], lamps: Parts = [], roof: Parts = [], turf: Parts = [];
  const rooms = new Facade();
  // The galleries reach back into two long wings on either side of the central court.
  for (const [x,z,w,d,h] of [[1,6,91,106,15.3],[-72,26,56,56,13.8],[73,12,54,32,14],[78,39,44,26,12.7]]) {
    const base = rect(w,d,x,z);
    rooms.ring(base,0,h,{style:'plaster',colour:marble,bay:6.6,floor:6.7,above:true,skip:x===1?[0]:[]});
    stone.push(prism(base,-4,.66,grey),prism(rect(w+.7,d+.7,x,z),h-.39,h,white),prism(base,h,h+.24,0x928e86));
    for (const n of sides) {
      const u = x+n*w*.24;
      stone.push(block(u,h+.72,z,w*.3,.96,d*.68,grey));
      glass.push(prism(rect(w*.29,d*.67,u,z),h+1.2,h+2.28,0x68777e,rect(w*.19,d*.6,u,z)));
      for (let i=-5;i<=5;i++) gates.push(block(u,h+2.29,z+i*d*.058,w*.19,.13,.15,0xaaa9a5));
      for (let i=-2;i<=2;i++) gates.push(block(u+i*w*.038,h+2.32,z,.19,.13,d*.6,0x939698));
    }
  }
  blocks.push(block(1,6.66,-48,94,17,2,marble),block(0,9.4,-48.5,28,21.8,8.9,marble));
  for (const [y,h,d,c] of [[1.1,2.8,2.6,grey],[2.55,.24,2.96,white],[12.5,.3,2.26,marble],
    [13.12,.36,2.76,grey],[13.62,.7,3.42,marble],[14.09,.26,3.87,white],[15.05,.28,2.56,white]])
    stone.push(block(1,y,-48,94.7,h,d,c));
  roof.push(prism(rect(95,49,1,-24.75),15.2,18.6,0x894f39,rect(88,33,1,-24.75)));
  for (const s of sides) {
    for (let i=0;i<5;i++) {
      const x = s*(18.7+6.04*i);
      stone.push(block(x,7.47,-49.08,3.56,6.7,.44,white),block(x,7.47,-49.33,2.85,5.73,.17,grey),
        block(x,4.28,-49.32,3.81,.35,.66,marble),block(x,10.86,-49.29,3.84,.39,.56,white));
      panes.push(block(x,7.47,-49.45,2.42,5.46,.15,0x384457));
      for (const n of sides) gates.push(block(x+.39*n,7.47,-49.56,.09,5.45,.09,iron),block(x,7.47+1.15*n,-49.57,2.44,.1,.09,iron));
    }
    const x = 12.15*s;
    blocks.push(block(x,10,-54.17,3.07,20.64,1.3,marble));
    for (const [y,h,w] of [[2.44,.52,3.54],[3.08,.72,3.23],[14.28,.36,3.46],[14.77,.64,3.93],[15.21,.25,4.44]])
      stone.push(block(x,y,-54.6,w,h,1.36,white));
    // Long exhibition hangings flank the doors.
    gates.push(block(x,8.63,-55,2.19,9.5,.14,s>0?0x8c2631:0x245367),
      block(x,13.46,-55,2.6,.12,.24,brass),block(x,4.68,-55.1,2.24,.4,.1,brass));
    for (let i=-1;i<=1;i++) gates.push(block(0,0,0,1.82,.26,.06,0xecd9b5).rotateZ(.26*i).translate(x,9+i*1.61,-55.13));
  }
  stone.push(block(0,17.24,-53.28,22,4.58,1.01,white));
  for (const s of sides) for (const i of [0,1])
    for (let j=0;j<19;j++) {
      const h = j%4===2 ? .09 : .16;
      stone.push(block(s*(2.28+j*.21),17.18+i*.54,-53.79,.11,h,.03,grey));
    }
  // Recess all three gates behind a single pierced marble face.
  const front = new THREE.Shape();
  front.moveTo(-10.7,2.25);
  for (const x of [-step,0,step]) {
    front.lineTo(x-radius,2.25); front.absarc(x,spring,radius,Math.PI,0,true); front.lineTo(x+radius,2.25);
    stone.push(moulding.clone().translate(x,0,0));
    panes.push(arch(radius,0,-53.15,.17,0x28324a).translate(x,0,0));
    for (let i=-2;i<=2;i++) {
      const h = 7.7+Math.sqrt(radius**2-(i*.86)**2);
      gates.push(block(x+i*.86,2.38+h/2,-53.36,.105,h,.15,iron));
    }
    for (const s of sides) {
      gates.push(block(x+s*1.61,3.67,-53.54,1.32,2.46,.17,iron),
        block(x+s*.97,3.69,-53.55,.11,2.5,.23,brass),block(x+s*.46,2.73,-53.49,.9,.55,.23,iron));
      for (let j=-2;j<=2;j++) gates.push(block(x+s*1.61+j*.24,3.69,-53.65,.04,2.3,.06,brass));
    }
    for (const y of [2.47,4.88,5.19,7.03,10.26]) gates.push(block(x,y,-53.35,4.7,.16,.23,iron));
    for (const s of sides) gates.push(block(x+.17*s,3.62,-53.56,.06,.86,.11,brass));
    gates.push(dye(rod(.044,.044,4.2,x,8,-54.14),iron),dye(rod(.38,.12,.44,x,7.78,-54.14),iron),
      dye(rod(.22,.4,.23,x,6.94,-54.14),iron));
    lamps.push(dye(rod(.27,.31,.68,x,7.13,-54.14),0xffdd94));
  }
  front.lineTo(10.7,2.25); front.lineTo(10.7,14.3); front.lineTo(-10.7,14.3);
  stone.push(plate(front,1.64,-54.4,white));
  for (const x of [-1.5,-.5,.5,1.5]) stone.push(column.clone().translate(x*step,0,0));
  for (const [y,h,w,d,c] of [[14.52,.28,28.4,12.56,marble],[14.88,.38,28.6,13,white],
    [19.51,.3,28.6,13.2,grey],[19.99,.66,29,13.6,marble],[20.42,.26,29.6,14,white]])
    stone.push(block(0,y,-48.5,w,h,d,c));
  for (let i=-25;i<=25;i++) stone.push(block(i*.56,19.67,-55.13,.3,.36,.42,white));
  blocks.push(block(0,17.92,-28.05,28.4,5.12,31.9,marble));
  roof.push(prism(rect(29.7,43,0,-34),20.55,22.1,0x925039,rect(22,36,0,-34)));
  for (const r of [1.36,1.13,.85]) stone.push(dye(rod(r,r,.46,0,0,0,32).rotateX(Math.PI/2).translate(0,17.24,-54.78+r*.56),r===1.13?grey:white));
  // The steps stop before the drive.
  for (let i=0;i<13;i++) {
    const h = .36+.165*i;
    stone.push(block(0,(h-.75)/2,-64+i*.46,22.4,h+.75,.47,0xc0ac91),
      block(0,h-.025,-64.025+i*.46,22.4,.055,.54,white));
  }
  stone.push(block(0,.7,-55,22.4,3.28,6.48,marble));
  for (const s of sides) {
    stone.push(block(s*11.7,.84,-56.2,1.2,3.28,4.1,marble),
      block(0,0,0,1.22,2.46,6.4,white).rotateX(-.33).translate(s*11.7,.79,-60.97));
    for (const i of [0,3,6,9,12]) gates.push(block(s*3.05,.81+i*.165,-64+i*.46,.07,.99,.07,iron));
    gates.push(dye(bar([s*3.05,1.3,-64.16],[s*3.05,3.34,-58.32],.055),iron));
    const x = s*13.65, z = -68.6;
    turf.push(block(s*28.2,-.42,-58.2,31,1.32,16,0x668043));
    stone.push(block(s*28.2,-.18,-66.22,31.2,.89,.17,grey));
    for (const k of sides) stone.push(block(s*28.2+k*15.52,-.18,-58.2,.17,.89,16,grey));
    gates.push(dye(rod(.17,.072,22,x,-.7,z,10),iron),dye(rod(.54,.23,1.6,x,-.22,z),iron),dye(rod(.22,.06,.39,x,21.3,z),brass));
    // Strips follow the same folds, with the free edge falling away from the pole.
    const fold = (i: number) => new THREE.Vector3(x-i*.46,-1-.048*i+.09*Math.sin(i*1.1),z+.33*Math.sin(i*.93));
    const flag = (y: number, h: number, c: number, first=0, last=8) => {
      for (let i=first; i<last; i++) {
        const shape = new THREE.PlaneGeometry(1,1), a = shape.attributes.position;
        for (let j=0;j<4;j++) {
          const p = fold(i+j%2);
          a.setXYZ(j,p.x,p.y+y-(j>1?h:0),p.z);
        }
        shape.computeVertexNormals(); gates.push(dye(shape,c));
      }
    };
    if (s>0) {
      for (let j=0;j<13;j++) flag(22-j*.16,.16,j%2?white:0xad2333,j<7?3:0);
      flag(22,1.12,0x1d3359,0,3);
      const star = new THREE.Shape();
      for (let i=0;i<10;i++) {
        const r = i%2?.024:.058, a = i*Math.PI/5;
        if (!i) star.moveTo(0,r); else star.lineTo(r*Math.sin(a),r*Math.cos(a));
      }
      const stamp = dye(new THREE.ShapeGeometry(star),white);
      for (let j=0;j<9;j++) for (let k=0;k<6-j%2;k++) {
        const u = .25+k*.5+j%2*.25, i = Math.floor(u);
        const p = fold(i).lerp(fold(i+1),u-i);
        const angle = Math.atan2(fold(i+1).z-fold(i).z,.46);
        for (const side of sides) gates.push(stamp.clone().rotateY(angle).translate(p.x,p.y+21.89-j*.112,p.z+side*.009));
      }
    } else { flag(22,2.04,0x1e3967); flag(19.46,1.9,white); }
  }
  const windows = lights(panes,0xffc176), water = pools(stone);
  windows.receiveShadow = true;
  (windows.material as THREE.MeshStandardMaterial).roughness = .76;
  return group(made(stone,'stone'),made(blocks,'ashlar'),rooms.mesh(),made(glass,'paint'),made(gates,'paint'),
    made(roof,'tiles'),made(turf,'grass'),lights(lamps,0xffdc99),inscription(),windows,water,aprons());
}

export default [
  {
    name: 'Detroit Institute of Arts', lat: 42.359395, lon: -83.0644905, look: 244, clear: 37,
    frontage: { width: 0, noParking: 0, free: [[0,-58,12],[13.9,-69,1.7],[-13.9,-69,1.7],[-15,-56,5.5]],
      lights: [[-6,6,-55,65,14,0,-1,1,.78,.47],[0,6,-55,65,14,0,-1,1,.78,.47],[6,6,-55,65,14,0,-1,1,.78,.47]] },
    body: [[[-100,-2],[-46,-2],[-46,-49],[-14,-49],[-14,-55],[-12,-55],[-12,-64],[12,-64],[12,-55],[14,-55],[14,-49],[48,-49],[48,-4],[100,-4],[100,52],[56,52],[56,28],[46,28],[46,59],[-44,59],[-44,54],[-100,54]],
      rect(24,8.3,-.96,-83.4),ngon(5.32,24,0,33.14,-83.45),ngon(5.32,24,0,-35.1,-83.08)],
    build: institute,
    // Follow the drive at the foot of the stairs. Levelling it to the gallery floor floods the walk.
    fit(o, land) {
      const y = land(o.position.x-57.5,o.position.z+28);
      if (y===null) return;
      o.position.y = y;
      const apron = o.children[11] as THREE.Mesh, p = apron.geometry.attributes.position;
      const c = Math.cos(o.rotation.y), s = -Math.sin(o.rotation.y);
      const heights = new Map<number,number>();
      for (let i=0; i<p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), key = Math.round(x*1000)*1e6+Math.round(z*1000);
        let base = heights.get(key);
        if (base===undefined) {
          base = land(o.position.x+c*x-s*z,o.position.z+s*x+c*z) ?? y;
          heights.set(key,base);
        }
        p.setY(i,base-y+.08+apron.userData.offset[i]);
      }
      p.needsUpdate = true; apron.geometry.computeBoundingSphere();
    },
    move(o, t, night) {
      flood(o.children[0],night,0xffe1b2,.6,22);
      flood(o.children[1],night,0xffe4bb,.42,22);
      flood(o.children[2],night,0xffe3cb,.16);
      shine(o.children[7],night,3);
      shine(o.children[9],night,.29);
      o.children[10].userData.flow(t,night);
    },
  },
] satisfies Landmark[];
