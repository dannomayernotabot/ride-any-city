import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, Facade, flood, group, join, lights, made, plate, prism, rect, rod, shine, type Parts } from '../../../src/landmarks/kit';

const cream = 0xe5d4b9, buff = 0xc5af92, limestone = 0xd6c2a7, bronze = 0x544232, dark = 0x382e28;
const mint = 0x639783, brass = 0xe6b65b;
const block = (x: number,y: number,z: number,w: number,h: number,d: number,c: number) => dye(box(w,h,d,x,y,z),c);

// Two narrow lights over one wide arch. The transom and jambs sit behind its lip.
function head(r: number, c: number, rim = 0) {
  const s = new THREE.Shape();
  s.absarc(0,0,r,0,Math.PI,false);
  if (rim) s.absarc(0,0,r-rim,Math.PI,0,true);
  return plate(s,rim ? .24 : .08,0,c,5);
}
const bay = join([
  block(0,7.2,.25,5.1,15,1,limestone),block(0,.24,-.36,5.1,.75,.44,bronze),
  block(0,4.56,-.35,4.08,7.86,.21,dark),head(2.04,dark).translate(0,8.49,-.44),
  head(2.22,cream,.19).translate(0,8.49,-.65),
  block(0,8.44,-.52,4.08,.16,.14,bronze),block(0,3.43,-.53,4.08,.13,.12,brass),
  block(0,10.99,-.26,5.1,.16,.53,cream),
  ...[-1,1].flatMap(s=>[
    block(2.13*s,4.59,-.53,.2,7.85,.28,cream),block(.72*s,4.65,-.52,.13,7.7,.15,bronze),
    block(.93*s,12.45,-.36,1.52,2.42,.23,dark),head(.76,dark).translate(.93*s,13.66,-.47),
    block(.93*s,12.12,-.5,1.54,.1,.08,bronze),
  ]),
]);
const panes = join([block(0,4.5,-.47,3.94,7.75,.025,0x667781),
  ...[-.93,.93].map(x=>block(x,12.48,-.49,1.4,2.28,.02,0x6a7374))]);
// The small fanlights sit flat against the wall between projecting stone piers.
const top = dye(new THREE.CircleGeometry(.81,10,0,Math.PI),dark);
const pier = join([block(0,0,0,.92,1,.74,limestone),block(0,0,-.36,.54,1,.28,cream)]);
const fin = join([block(0,.75,0,.84,1.6,.86,cream),block(0,1.65,0,.43,.65,.62,buff)]);

// Stamp the ribs straight into the final rows. Hundreds of cloned, scaled and
// rotated geometries would stall the ride when the crown comes into range.
function ribs() {
  const rows: [THREE.BufferGeometry, number, number, number, number, number, number, number][] = [];
  const put = (...row: typeof rows[number]) => rows.push(row);
  const mesh = () => {
    const size = rows.reduce((n,[g])=>n+g.attributes.position.count*3,0);
    const pos = new Float32Array(size), nor = new Float32Array(size), rgb = new Float32Array(size);
    let k = 0;
    for (const [g,x,y,z,turn,w,h,d] of rows) {
      const a = g.attributes, p = a.position.array, n = a.normal.array, c = Math.cos(turn), s = Math.sin(turn);
      rgb.set(a.color.array,k);
      for (let i=0;i<p.length;i+=3,k+=3) {
        pos[k] = x+c*w*p[i]+s*d*p[i+2]; pos[k+1] = y+h*p[i+1]; pos[k+2] = z-s*w*p[i]+c*d*p[i+2];
        nor[k] = c*n[i]+s*n[i+2]; nor[k+1] = n[i+1]; nor[k+2] = c*n[i+2]-s*n[i];
      }
    }
    const out = new THREE.BufferGeometry();
    for (const [name,a] of Object.entries({position:pos,normal:nor,color:rgb})) out.setAttribute(name,new THREE.BufferAttribute(a,3));
    return out;
  };
  return { put, mesh };
}

function fisher() {
  const row = ribs(), wall = new Facade(), stone: Parts = [], glass: Parts = [], metal: Parts = [], gold: Parts = [], lamps: Parts = [];
  const detail: Parts = [], high: Parts = [], sides = [-1,1], right = Math.PI/2;
  // Lower theatre and service courts behind the L of offices.
  const back = [[-33,-32],[47,-32],[47,12],[41,12],[41,18],[33,18],[33,11],[29,11],[29,17],[20,17],[20,8],[-14,8],[-14,21],[-12,21],[-12,33],[-22,33],[-22,25],[-33,25]] satisfies [number,number][];
  wall.ring(back,0,26,{style:'plaster',colour:buff,bay:3.5,floor:4.3,above:true});
  stone.push(prism(back,-2,.42,buff),prism(back,25.7,26.5,0x81776b),block(0,32,-11,40,13,33,buff));
  for (const [x,z,w,d] of [[0,-11,40,33],[33,-7,17,23],[-18,12,10,20]]) {
    const y = x ? 26.6 : 38.6;
    stone.push(block(x,y,z,w+.4,.6,d+.4,0x756c62),block(x,y+1.6,z,w*.55,3,d*.6,0xa79b88));
    for (const s of sides) metal.push(block(x+s*w*.15,y+3.2,z,3,.52,5,0x504b46));
  }
  function arcade(x: number,z: number,count: number,turn: number,door: number) {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x,0,z);
    for (let i=0; i<count; i++) {
      const u = (i+.5)*5.1;
      if (i === door) {
        stone.push(place(head(4.7,bronze,.45).translate(u,9,-1.06)),
          place(block(u,6.6,-.73,8.5,5,.16,dark)),place(head(4.26,dark).translate(u,9,-.81)));
        glass.push(place(block(u,6.63,-.83,7.9,4.2,.12,0x415160)));
        for (let j=-2;j<=2;j++) {
          metal.push(place(block(u+1.42*j,7.88,-.96,.12,8.5,.12,bronze)));
          metal.push(place(block(u+1.42*j,1.94,-.64,1.42,3.7,.28,bronze)));
          glass.push(place(block(u+1.42*j,2.05,-.79,1.18,3.12,.1,0x544b3b)));
          metal.push(place(block(u+1.42*j,1.22,-.89,.9,.08,.1,brass)));
        }
        for (const s of sides) {
          stone.push(place(block(u+s*4.54,4.58,-.86,.53,9,.6,bronze)));
          lamps.push(place(block(u+s*5.36,5.3,-.77,.38,2,.42,brass)));
        }
      }
      detail.push(place(bay.clone().translate(u,0,0)));
      glass.push(place(panes.clone().translate(u,0,0)));
    }
    const w = count*5.1;
    for (const [y,d,h,c] of [[14.78,1.8,.5,cream],[4.27,2.35,.88,dark],[4.8,2.5,.13,brass],[3.84,2.48,.12,brass]])
      metal.push(place(block(w/2,y,-.94,w,h,d,c)));
    metal.push(place(block(door*5.1+2.55,4.13,-2,14,.85,3.6,bronze)));
    lamps.push(place(block(door*5.1+2.55,3.73,-2.07,13.8,.16,3.48,0xffdd94)));
  }
  arcade(-52.5,-57.3,19,0,5);
  arcade(-52,58,22,right,13);
  // Keep the long piers continuous through the successive setbacks.
  function offices(x: number,z: number,w: number,d: number,y: number,h: number,n: number) {
    const plan = rect(w,d,x,z);
    wall.ring(plan,y,h,{style:'piers',colour:limestone,bay:w/n,floor:4.04,above:true,seed:.29});
    stone.push(prism(plan,y-.35,y+.11,buff),prism(plan,h-.08,h+.5,buff),prism(rect(w-1.3,d-1.3,x,z),h+.45,h+.58,0x71665c));
    for (const s of sides) for (const side of [false,true]) {
      const size = side ? d : w, count = side ? Math.round(d*n/w) : n;
      for (let i=0; i<=count; i++) {
        const u = size*(i/count-.5), a = side ? x-s*w/2 : x+u, b = side ? z-u : z-s*d/2;
        const turn = (side ? right : 0)+(s<0 ? Math.PI : 0);
        const big = i%2===0 || i===count;
        // Six office bays give way to four great arches on the tower.
        const end = h===105 && !side && Math.abs(u)<8 ? 92 : h;
        row.put(pier,a,(y+end)/2,b,turn,big ? 1.18 : .51,end-y,big ? 1 : .62);
        if (big && end===h) {
          const rise = Math.abs(i-count/2)<count*.22 ? 1.9 : i%4 ? .73 : 1.18;
          row.put(fin,a,h-.22,b,turn,1,rise,1);
        }
        if (i<count && (side ? x!==24 : h<60 && x!==-42)) {
          const half = size/count/2;
          row.put(top,a+(side?-s*.12:half),h-1.12,b-(side?half:s*.12),turn,1,1,1);
        }
      }
    }
  }
  stone.push(block(-52,6.4,-55.8,1.4,17,3.4,limestone),block(-3.5,6.5,-42,97,17,30,buff),block(-42,6.5,14,18,17,88,buff));
  offices(24,-45,46,25.5,15,50.4,18);
  offices(-42,12.5,18,90,15,50.3,7);
  offices(-25,-44,54,23,15,73,21);
  offices(-25,-44,43.5,22,73,89,17);
  offices(-25,-44,32,27.6,15,105,12);
  offices(-25,-45,26,21,105,114,10);
  for (const s of sides) {
    const put = (g: THREE.BufferGeometry) => g.rotateY(s>0?0:Math.PI).translate(-25,0,-44-s*13.8);
    stone.push(put(block(0,98.35,-.08,16,13.2,.36,limestone)),put(block(0,91.98,-.23,16.7,.45,.76,buff)));
    for (const x of [-8,-4,0,4,8]) {
      row.put(pier,x-25,98.6,-44-s*14.1,s>0?0:Math.PI,.95,13.6,1);
      row.put(fin,x-25,105,-44-s*14,s>0?0:Math.PI,1,x ? 1.24 : 1.8,1);
    }
    for (const x of [-6,-2,2,6]) {
      stone.push(put(block(x,96.48,-.3,2.87,7.96,.16,dark)),put(head(1.44,dark).translate(x,100.46,-.38)),
        put(head(1.65,cream,.23).translate(x,100.46,-.61)),put(block(x,92.41,-.4,3.25,.34,.68,cream)));
      high.push(put(block(x,96.54,-.4,2.55,7.8,.06,0x788991)),put(head(1.27,0x788991).translate(x,100.44,-.43)));
      for (const y of [94.5,96.5,98.5,100.45]) metal.push(put(block(x,y,-.5,2.84,.18,.16,bronze)));
      for (const k of sides) metal.push(put(block(x+k*.44,97.08,-.47,.086,9.03,.1,bronze)));
      for (const k of sides) {
        stone.push(put(block(x+k*.73,103.32,-.32,1.02,1.09,.19,dark)),put(top.clone().scale(.63,.63,1).translate(x+k*.73,103.86,-.41)));
        high.push(put(block(x+k*.73,103.32,-.43,.81,.91,.05,0x71838c)));
      }
    }
  }
  // The narrower sides have three bays.
  for (const s of sides) for (const i of [-1,0,1]) {
    const x = -25+s*16.68, z = -44+4.2*i;
    stone.push(block(x,96,z,.38,8,3,dark),head(1.5,dark).rotateY(right).translate(x+.05,100,z),
      block(x,99,z+1.92,1,18,.76,cream),block(x,108,z+1.92,.6,2,.42,buff));
    high.push(block(x,96,z,.49,7.9,2.56,0x5c656b));
    for (const y of [93,96,99]) metal.push(block(x,y,z,.56,.2,2.9,bronze));
  }
  // The street wings end in short returns. Keep the theatre bridge on Second.
  wall.ring(rect(18.1,88.2,-42,14),.54,14.88,{style:'hall',colour:buff,bay:4.4,floor:7.15,above:true,skip:[0,3]});
  wall.ring(rect(45.2,30.2,24.5,-42),.54,14.88,{style:'hall',colour:buff,bay:4.6,floor:7.15,above:true,skip:[0,3]});
  for (const [x,z,w,d] of [[-42,32,9,18],[-42,-12,10,13],[30,-45,16,11]]) {
    stone.push(block(x,52,z,w,2.4,d,buff),block(x,53.27,z,w+.45,.33,d+.45,0x807568));
    for (const s of sides) metal.push(block(x+s*w*.23,53.7,z,w*.3,.64,d*.6,0x676258));
  }
  // Green tile in daylight. Amber light reaches just the roof after dusk.
  const hip = (w: number) => rect(w,w*.89,-25,-45);
  gold.push(prism(hip(23),114,124,mint,hip(4.3)),prism(hip(4.35),124,126,brass,hip(.7)));
  for (const s of sides) for (const t of sides) gold.push(dye(bar([-25+s*11.5,114,-45+t*10.23],[-25+s*2.15,124,-45+t*1.91],.18,.12,5),brass));
  for (let i=1;i<=9;i++) {
    const w = 23-1.87*i;
    gold.push(prism(hip(w+.27),114+i,114.16+i,0x88b89d,hip(w-.05)));
  }
  for (const s of sides) for (const i of [-1,0,1]) {
    const y = i ? 116.4 : 119.6;
    gold.push(block(-25+s*(11.5-.935*(y-114)),y,-45+i*3.7,1.55,1.48,1.07,0x273c36));
  }
  for (let i=0;i<6;i++) metal.push(dye(rod(.34-i*.035,.31-i*.035,3,-25,126+i*3,-45),i%2?cream:0x993929));
  lamps.push(dye(rod(.22,.21,.63,-25,144,-45),0xffc781));
  detail.push(row.mesh());
  return group(wall.mesh(),group(made(stone,'stone'),made(detail,'stone')),made(metal,'paint'),made(glass,'glass'),made(gold,'copper'),lights(lamps,0xffb950),lights(high,0xffc280));
}

export default [
  {
    name: 'Fisher Building', lat: 42.3695751, lon: -83.0775068, look: 154, clear: 35, high: true, near: 3600,
    spots: [[-25,-44,22]],
    body: [[[-52,-57],[47,-57],[47,12],[41,12],[41,18],[33,18],[33,11],[29,11],[29,17],[20,17],[20,8],[-14,8],[-14,21],[-12,21],[-12,33],[-22,33],[-22,25],[-33,25],[-33,58],[-52,58]]],
    frontage: { width: 0, noParking: 0, lights: [[-24,4,-60,52,14,0,-1,1,.7,.37],[-54,4,-11,48,13,-1,0,1,.7,.37]] },
    build: fisher,
    // From the stadium district the piers are less than a pixel wide. Keep the tower, crown and lights.
    visit(o, _, _night, x, z) {
      const near = Math.hypot(x,z) < 2600;
      o.children[1].children[1].visible = o.children[3].visible = near;
      return false;
    },
    move(o, _, night) {
      flood(o.children[0],night,0xffd58f,.23,110);
      flood(o.children[1],night,0xffd58f,.29,120);
      flood(o.children[4],night,0xff8c14,8.8,250);
      shine(o.children[5],night,2);
      shine(o.children[6],night,.14);
    },
  },
] satisfies Landmark[];
