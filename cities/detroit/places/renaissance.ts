import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, flood, group, join, lights, made, prism, rod, shine, type Parts, type P3 } from '../../../src/landmarks/kit';

const limestone = 0xb8b4a8, cap = 0xd6d1c3, shadow = 0x625f57, bronze = 0x394448, trim = 0xbfcac9, warm = 0xffe6bb;
const block = (w: number,h: number,d: number,x: number,y: number,z: number,c: number) => dye(box(w,h,d,x,y,z),c);

function sign(text: string,x: number,y: number,z: number) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#212e34'; g.fillRect(0,0,768,64);
  g.fillStyle = '#eee6cc'; g.font = '500 38px Overpass, sans-serif'; g.textAlign = 'center';
  g.fillText(text,384,46,736);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10,.83), new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(c) }));
  m.position.set(x,y,z); m.rotation.y = z<0 ? Math.PI : 0;
  return m;
}

function podium() {
  const stone: Parts = [], glass: Parts = [], metal: Parts = [], lamps: Parts = [], wood: Parts = [];
  // Street level on Jefferson is about 3.5 m higher than the river entrance.
  stone.push(block(188,19,145,2,7,-25,shadow), block(193,.55,146,2,16.65,-25,limestone));
  // The map measures the raised towers from different points on the slope.
  // Seat the high northwest octagon and the round shafts on the same roof.
  const foot = (r: number): [number,number][] =>
    [[-6,-r],[6,-r],[r,-6],[r,6],[6,r],[-6,r],[-r,6],[-r,-6]].map(([x,z])=>[x-46.2,z-49.1]);
  stone.push(prism(foot(23.6),16.4,18.46,shadow),prism(foot(24),18.4,18.72,limestone),
    prism(foot(24.3),16.8,17.23,limestone));
  for (const [x,z,h] of [[-46,-77.4,19.5],[-46,-20.7,17.85],[46.6,-76.4,18]]) {
    stone.push(dye(rod(6.25,6.25,h-16.6,x,16.6,z,16),shadow),
      dye(rod(6.54,6.54,.29,x,h-.28,z,16),limestone));
  }
  // Continuous glazing between the setbacks. The raised tower parts stay on the map.
  for (const s of [-1,1]) {
    const x = 2+s*96;
    glass.push(block(2,18,184,x,7,-4,0x50646d));
    for (const y of [6,11,16.5]) stone.push(block(5,1,186,x,y,-4,limestone));
    for (let i=-11;i<=10;i++) stone.push(block(.86,18,.84,x+s,7,8*i,limestone));
    const cx = s*58-1, w = 68;
    stone.push(block(w+3,17,45,cx,6,66,shadow),block(w+4,.76,45,cx,16.545,66,limestone),
      block(w+1,1.4,9,cx,6.32,90,limestone),block(w+1,.26,9,cx,7.13,90,cap),
      block(w,.38,8,cx,5.47,90,shadow),block(2.4,19,23,cx+s*34,7,81,limestone),block(3.3,19,23,cx-s*33,7,81,limestone));
    glass.push(block(w,8,2,cx,2,92,0x53686b),block(w,9,2,cx,11.55,89.8,0x456477));
    for (let i=-16;i<=16;i++) {
      const u = cx+i*2;
      metal.push(block(.083,9,.18,u,11.56,90.86,bronze),block(.1,7,.16,u,2,93,trim));
      if (i%4===0) {
        stone.push(block(1.04,8,1.2,u,2,94,limestone));
        lamps.push(block(2.8,.08,.1,u,5.28,94.04,warm));
      }
    }
    for (const y of [8.35,10.65,12.95,15.25]) metal.push(block(w,.15,.46,cx,y,90.95,trim));
    for (const y of [7.54,8.51]) metal.push(block(w,.08,.1,cx,y,94.34,trim));
    for (let i=-13;i<=13;i++) metal.push(block(.065,1.28,.08,cx+i*2.5,7.9,94.34,bronze));
    stone.push(block(w+1,1,5,cx,16.44,90,limestone));
  }

  // A fan of glass leaning over the doors, with a vaulted skylight behind it.
  const front = (u: number, y: number, out=0): P3 => [-1+u*(20+.265*(y-5)), y, 95.6-2*u*u+.19*(y-5)+out];
  const crest = (u: number) => 30-10*u*u;
  const panes: Parts = [], bars: Parts = [], skin: number[] = [], lines: number[] = [];
  const face = (p: number[], a: P3,b: P3,c: P3,d: P3) => p.push(...a,...b,...c,...a,...c,...d);
  const sheet = (p: number[],c: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.computeVertexNormals();
    return dye(g,c);
  };
  for (let i=-12;i<=12;i++) {
    const u = i/12, v = (i+1)/12, h = crest(u), k = crest(v), a = front(u,h), b = front(v,k);
    metal.push(dye(bar(front(u,5),a,.055,.055,5),bronze));
    if (i===12) break;
    face(skin,front(u,5),front(v,5),b,a);
    face(skin,a,b,[b[0],k,48],[a[0],h,48]);
    face(skin,[a[0],h,48],[b[0],k,48],[b[0],18,48],[a[0],18,48]);
    metal.push(dye(bar(a,b,.25,.25,8),cap),block(.12,.13,a[2]-48,a[0],h,(48+a[2])/2,trim));
    for (let y=6.5;y<Math.max(h,k);y+=1.5) {
      const l = Math.min(h-.12,y), r = Math.min(k-.12,y);
      if (Math.min(l,r)<y-1.5) continue;
      face(lines,front(u,l,.065),front(v,r,.065),front(v,r+.083,.065),front(u,l+.083,.065));
    }
    for (let z=54;z<96;z+=7) bars.push(dye(bar([a[0],h-.26,z],[b[0],k-.26,z],.16,.16,5),cap));
  }
  for (const s of [-1,1]) {
    const a = front(s,20), b = front(s,5);
    face(skin,b,a,[a[0],20,48],[b[0],5,48]);
    stone.push(block(3.4,20,45,s*20.9-1,8,71,limestone));
    for (let i=0;i<5;i++) {
      const z = 58+i*7;
      metal.push(dye(rod(.23,.23,20,s*18.4-1,0,z),trim));
      lamps.push(dye(rod(.23,.23,.24,s*18.4-1,18,z),warm));
    }
    glass.push(block(.5,16,44,18.7*s-1,8,70,0x37434a));
    for (const y of [6,11,16]) {
      wood.push(block(4,1.3,41,17*s-1,y,70,0xa96336));
      lamps.push(block(.14,.1,40,15*s-1,y-.52,70,warm));
    }
  }
  metal.push(sheet(lines,trim));
  panes.push(sheet(skin,0x71acb1));
  stone.push(block(48,21,4,-1,8.5,47,shadow),block(39,.35,48,-1,.1,70,limestone));
  glass.push(block(35,19,.5,-1,9.5,50,0x496374));
  for (const y of [6,11,16]) {
    wood.push(block(34,1.2,4,-1,y,52,0xb67346));
    lamps.push(block(32,.09,.1,-1,y-.5,54,warm));
  }
  for (let i=-8;i<=8;i++) metal.push(block(.13,19,.21,2*i-1,9.5,50.4,trim));
  // Fan palms seen through the glass, on either side of the lobby.
  const leaves: Parts = [];
  for (const s of [-1,1]) for (let i=0;i<4;i++) {
    const x = s*11-1, z = 58+i*9, h = 14+Math.sin(i*7+s)*1.8;
    wood.push(dye(rod(.27,.18,h,x,0,z),0x69513e));
    for (let j=0;j<18;j++) {
      const a = j*2.4, y = 1.2*Math.sin(7*j);
      leaves.push(dye(new THREE.OctahedronGeometry(1).scale(.47,.16,2.3).rotateX(-.13*y)
        .translate(0,y*.4,2.1).rotateY(a).translate(x,h,z),j%2 ? 0x546629 : 0x293f24));
    }
  }
  function doors(x: number, y: number, z: number, s: number) {
    glass.push(block(38,7,.4,x,y+1.6,z,0x466070));
    for (let i=-10;i<=10;i++) metal.push(block(.1,6,.22,x+i*1.9,y+2,z+s*.26,bronze));
    for (const h of [2.6,4.65]) metal.push(block(38,.13,.26,x,y+h,z+s*.26,trim));
    for (const i of [-3,0,3]) {
      const u=x+i*1.9;
      for (const j of [-1,1]) metal.push(block(.15,3,.25,u+j*1.86,y+1.3,z+s*.35,trim),block(.05,.87,.11,u+j*.2,y+1.12,z+s*.48,cap));
      metal.push(block(4,.32,.47,u,y+2.81,z+s*.33,bronze),block(3.7,.18,.1,u,y+.11,z+s*.28,trim));
      for (const j of [-1,1]) {
        metal.push(block(.055,2.6,.21,u+j*.04,y+1.3,z+s*.3,trim));
        for (const h of [.72,1.51]) metal.push(block(.05,.04,.3,u+j*.2,y+h,z+s*.34,cap));
      }
      lamps.push(block(3.45,.09,.16,u,y+2.92,z+s*.57,warm));
    }
  }
  doors(-1,.94,94,1);
  stone.push(block(42,.36,5,-1,5.33,94,cap));
  for (const x of [-21,-11,9,19]) metal.push(dye(rod(.21,.21,6.8,x,-2,95.5),trim));
  for (const x of [-23,21]) {
    stone.push(block(6,2,5.4,x,0,96.7,limestone),block(6.15,.16,5.5,x,1.07,96.7,cap));
    for (let i=0;i<32;i++) {
      const h=.45+.32*Math.cos(2*i)**2;
      leaves.push(dye(new THREE.OctahedronGeometry(1).scale(.63,h,.71)
        .translate(x-2.37+i%8*.68,1.22+.13*Math.sin(7*i),95.3+Math.floor(i/8)*1.07),i%3 ? 0x566326 : 0x7e8138));
    }
    lamps.push(block(5.58,.08,.08,x,.95,99.41,warm));
  }

  // Jefferson Avenue.
  stone.push(block(184,18,5,2,7,-98,limestone),block(186,.65,7,2,16.41,-99,cap));
  glass.push(block(181,14,1,2,9,-101,0x456271));
  for (let i=-22;i<=22;i++) {
    metal.push(block(.15,14,.3,i*4,9,-101.5,trim));
    if (Math.abs(i)>5 && i%2===0) stone.push(block(1.45,15,2,i*4,8.9,-102,limestone));
  }
  for (const y of [9.2,13.1,16.2]) stone.push(block(184,.52,1.65,2,y,-101.6,limestone));
  glass.push(block(38,7,.4,-3,5.14,-104,0x466070));
  for (let i=-10;i<=10;i++) metal.push(block(.1,6,.22,-3+i*1.9,5.54,-104.26,bronze));
  lamps.push(block(37,.1,.14,-3,7.96,-104.32,warm));
  glass.push(block(42,8,3,-3,12.5,-103,0x618189));
  for (let i=-7;i<=7;i++) metal.push(block(.12,8,.22,-3+3*i,12.5,-104.6,trim));
  // Two bows of glass come to a point at either end. Tie the roof truss
  // back to the wall, with a clear span over the middle pair of doors.
  const lens = (i: number,y: number,side=-1): P3 => [-3+i*2,y,-107+side*(1-i*i/64)*(side<0 ? 6 : 2)];
  const brace = (a:P3,b:P3,r:number,c=trim) => metal.push(dye(bar(a,b,r,r,5),c));
  const wall: number[] = [], ribs: number[] = [];
  for (let i=-8;i<8;i++) {
    for (const s of [-1,1]) {
      const y = s<0 && i>=-3 && i<3 ? 8 : 3.45;
      const p = (h:number)=>lens(i,h,s), q = (h:number)=>lens(i+1,h,s);
      face(wall,p(y),q(y),q(20),p(20));
      for (let h=5.1;h<20;h+=1.55) if (h>=y) face(ribs,p(h),q(h),q(h+.058),p(h+.058));
      if (s<0 && y<8) brace(p(i%2 ? 4 : 14),q(i%2 ? 14 : 4),.025);
      brace(p(y),p(20),i%2?.043:.075,bronze);
      brace(p(19.45),q(19.45),.13);
      brace(p(y),q(y),.085);
    }
    face(wall,lens(i,19.5),lens(i+1,19.5),lens(i+1,19.5,1),lens(i,19.5,1));
    const low: P3 = [-2+i*2,16,-108.5];
    for (const s of [-1,1]) {
      brace(lens(i,19.45,s),low,.09);
      brace(low,lens(i+1,19.45,s),.09);
    }
    if (i<7) brace(low,[i*2,16,-108.5],.15);
    if (i%4===0) brace(lens(i,14),[-3+i*2,14,-103.5],.095);
  }
  brace(lens(8,3.5),lens(8,20),.1,bronze);
  panes.push(sheet(wall,0x5caeb5));
  metal.push(sheet(ribs,bronze));
  // Glass shelter over the pull-in, hung from the truss, and a lit vestibule.
  panes.push(block(18,.12,10,-3,8.16,-114,0x73b1bc));
  for (let i=-4;i<=4;i++) {
    const x = -3+i*2.2;
    metal.push(block(.105,.18,10,x,8.06,-114,trim));
    if (i%2===0) brace([x,8.15,-118.8],lens(i,14),.035);
  }
  for (const z of [-118.95,-114,-109.05]) metal.push(block(18,.19,.14,-3,8.05,z,trim));
  glass.push(block(12,4.7,.24,-3,5.73,-111.8,0x376072));
  for (let i=-4;i<=4;i++) {
    const x = -3+i*1.45;
    metal.push(block(.092,4.6,.2,x,5.7,-111.98,trim));
    if (i%2!==0) for (const s of [-1,1]) metal.push(block(.055,.92,.18,x+.14*s,4.91,-112.15,cap));
  }
  metal.push(block(12,.14,.25,-3,6.55,-111.99,trim));
  lamps.push(block(11.9,.09,.15,-3,6.68,-112,warm),block(17.8,.065,.12,-3,7.94,-118.89,warm));
  for (const x of [-17,-14,-11,-8,2,5,8,11]) {
    metal.push(dye(rod(.11,.11,1.75,x,3,-114,8),trim),dye(rod(.117,.117,.09,x,4.58,-114,8),bronze));
    lamps.push(dye(rod(.114,.114,.055,x,4.67,-114,8),warm));
  }
  // A single hall behind the whole window, without the lit office pattern.
  const screen = new THREE.Mesh(join(panes),new THREE.MeshStandardMaterial({
    vertexColors:true, transparent:true, opacity:.43, depthWrite:false, side:THREE.DoubleSide, metalness:.38, roughness:.17,
  }));
  const windows = new THREE.Mesh(join(glass),new THREE.MeshStandardMaterial({
    vertexColors:true, metalness:.48, roughness:.19, emissive:0xffce88,
  }));
  // A warm strip of light along the ceiling, fading down each bay.
  windows.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 bay;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbay=position;');
    shader.fragmentShader = 'varying vec3 bay;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      float level = bay.y-(bay.z < -98. ? 3.54 : 0.);
      float x = abs(bay.x), u = floor(x/4.);
      float lamp = .4+.6*sin(8.*u+2.);
      float line = smoothstep(.0,1.,fract((level+.25)/2.45));
      totalEmissiveRadiance *= .07+vec3(.09,.2,.32)+(.2+.65*step(.46,lamp))*line*line;`);
  };
  windows.receiveShadow = true;
  const o = group(made(stone,'concrete'),windows,made(metal,'paint'),screen,made(bars,'paint'),
    made(wood,'wood'),made(leaves,'grass'),lights(lamps,0xffbc78),
    sign('W I N T E R G A R D E N',-1,4.64,94.39),sign('R E N A I S S A N C E   C E N T E R',-3,7.31,-112.15));
  o.userData.dusk = (night: number) => {
    windows.material.emissiveIntensity = .18*night;
    screen.material.opacity = .54-.18*night;
  };
  return o;
}

export default [{
  name: 'Renaissance Center', lat: 42.3289835, lon: -83.039758, look: 330.5,
  spots: [[3.4,-4,2.4],[3,77,5],[-2.4,-114,4],[-2.9,-106,3]],
  body: [[[-95,-102],[-22,-102],[-22,-104],[-19,-104],[-19,-107],[-11,-111.5],[-3,-113],
    [5,-111.5],[13,-107],[13,-104],[16,-104],[16,-102],[99,-102],[99,89],[93,89],[93,94],[-94,94]],
    ...[-11,9].map((x): [number,number][] => [[x-.21,95.5],[x+.21,95.5]]),
    ...[-23,21].map((x): [number,number][] => [[x-3,94],[x+3,94],[x+3,99.4],[x-3,99.4]]),
    ...[-17,-14,-11,-8,2,5,8,11].map((x): [number,number][] => [[x-.11,-114],[x+.11,-114]])],
  frontage: { width: 0, noParking: 0,
    free: [[-3,-113,17],[-26,-114,10],[21,-114,10],...Array.from({length:9},(_,i): [number,number,number] => [i*20-80,105,15])],
    lights: [[-15,97],[13,97],[-11,-116],[6,-116]].map(([x,z])=>[x,4.4,z,65,15,0,0,1,.77,.49]) },
  build: podium,
  move(o,_,night) { o.userData.dusk(night); shine(o,night,2.4); flood(o,night,0xffdfae,.39,16); },
}] satisfies Landmark[];
