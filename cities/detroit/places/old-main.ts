import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, Facade, flood, group, join, lights, made, plate, prism, rect, rod, shine, type Parts } from '../../../src/landmarks/kit';

const ochre = 0xcf9453, buff = 0xe3ae67, russet = 0x995737, rock = 0x7a705f, sandstone = 0xb9a384;
const iron = 0x383333, slate = 0x7c7971, green = 0x446564, blue = 0x394658, sides = [-1,1];
// Reuse the same corners and normals for the hundreds of dressed stones and window bars.
const cube = box(1,1,1).toNonIndexed().deleteAttribute('uv');
const b = (x: number,y: number,z: number,w: number,h: number,d: number,c: number) => dye(cube.clone().scale(w,h,d).translate(x,y,z),c);
const at = (g: THREE.BufferGeometry,x: number,y: number,z: number) => g.clone().translate(x,y,z);
function round(r: number, h: number, rim: number, colour: number, d = .21) {
  const s = new THREE.Shape();
  s.absarc(0,0,r,0,Math.PI,false);
  s.lineTo(-r,-h);
  if (rim) {
    s.lineTo(-r+rim,-h); s.absarc(0,0,r-rim,Math.PI,0,true); s.lineTo(r-rim,-h);
  }
  s.lineTo(r,-h);
  return plate(s,d,0,colour,7);
}
function peak(w: number,h: number,d: number,c: number) {
  const s = new THREE.Shape();
  s.moveTo(-w/2,0); s.lineTo(0,h); s.lineTo(w/2,0);
  return plate(s,d,0,c);
}

// Clock, recessed dial, hands and the small arched vent above it. All four sides share the same time.
const disc = (r: number,z: number,c: number) => dye(rod(r,r,.14,0,0,0,40).rotateX(Math.PI/2).translate(0,0,z),c);
const clock = join([disc(2.08,-.16,russet),disc(1.84,-.28,sandstone),disc(1.65,-.4,iron),
  ...Array.from({length:12},(_,i)=>b(0,1.21,-.54,.087,.39,.07,iron).rotateZ(i*Math.PI/6)),
  b(0,.57,-.57,.115,1.22,.084,iron).rotateZ(-.91),b(0,.4,-.59,.15,.93,.1,iron).rotateZ(1.7),disc(.16,-.72,iron),
  round(.34,.9,0,iron).translate(0,4.04,-.17),round(.79,.21,.23,russet,.32).translate(0,3.95,-.33)]);
const dial = disc(1.45,-.52,0xffecd1);
const narrow = join([b(0,0,0,1.48,3.33,.18,iron),b(0,1.74,-.08,1.68,.22,.3,russet),
  b(0,-1.71,-.1,1.8,.22,.32,sandstone),b(0,.39,-.17,1.42,.11,.1,iron)]);
const arch = join([round(1.65,2.57,.24,russet),round(1.39,2.54,.13,sandstone,.24).translate(0,0,.08),
  b(0,-2.49,0,3.44,.24,.48,russet),b(0,-.41,0,.13,3.87,.15,iron),b(0,-.66,0,2.77,.14,.12,iron)]);
const pane = round(1.29,2.43,0,blue,.08);
const warrenArch = arch.clone().scale(.66,1,1), warrenPane = pane.clone().scale(.66,1,1);
const clockGable = peak(7.62,6.43,5.85,ochre);
const tall = join([round(.59,2.24,.15,russet),b(0,-2.26,0,1.3,.14,.3,sandstone)]);
const light = round(.48,2.2,0,blue,.09);
const finial = join([dye(rod(.35,.35,1.3),russet),dye(rod(.45,.32,.38,0,1.27),sandstone),dye(rod(.31,.07,.75,0,1.65),russet)]);
const turret = join([dye(rod(1.25,.85,1.64,0,0,0,8),slate),dye(rod(.87,.87,1.59,0,1.6,0,8),iron),
  ...[1.62,2.03,2.42,2.8,3.19].map(y=>dye(rod(.93,.93,.09,0,y,0,8),slate)),
  dye(rod(1.16,.09,3.92,0,3.24,0,8),slate)]);

function main() {
  const unlit: Parts = [], brick: Parts = [], stone: Parts = [], trim: Parts = [], roofs: Parts = [], panes: Parts = [], faces: Parts = [], lamps: Parts = [];
  const walls = new Facade();
  // Cass faces the clock. Behind it two courts open around the middle range.
  const range = (x: number,z: number,w: number,d: number,h: number,rise: number,skip: number[] = []) => {
    const p = rect(w,d,x,z);
    walls.ring(p,0,h,{style:'brick',colour:ochre,bay:3.2,floor:h/4,above:true,skip});
    stone.push(prism(p,-1.5,.35,rock),prism(rect(w+.25,d+.25,x,z),3.73,4,sandstone));
    trim.push(b(x,h-.36,z,w+.7,.52,d+.7,russet),b(x,h,z,w+1.1,.26,d+1.1,green));
    const inset = Math.min(w,d)*.46;
    roofs.push(prism(rect(w+.83,d+.83,x,z),h+.09,h+rise,slate,rect(w-2*inset,d-2*inset,x,z)));
  };
  range(-37,2.5,22.8,37,16.6,7);
  range(1,.5,21.4,38,16.3,6.8);
  range(-.5,27.4,94.6,23,16.8,7.7);
  range(-39,28,17.8,25.4,19,7.2);
  // The neighbour meets the west corner on a diagonal.
  range(42,27.18,12.1,26,18.6,6.1);
  const corner = [[36,39],[47,39],[47,46.7],[44.5,46.7],[44.5,49.8],[36,41.2]] satisfies [number,number][];
  walls.ring(corner,0,16.56,{style:'brick',colour:ochre,bay:3.2,floor:4.1,above:true});
  stone.push(prism(corner,-1.5,.35,rock));
  roofs.push(prism(corner,16.56,17,slate));
  range(-18,-25.5,16,12.4,12.4,4);

  for (const x of [-32,-8,28]) roofs.push(at(turret,x,23,27));
  for (const s of sides) {
    const wing = -1+s*17.5, end = -1+s*37.1;
    range(wing,-31.1,21,25.6,16.6,7.4,[0]);
    range(end,-32.22,18.2,32.42,19,7.9,s<0?[0,3]:[0]);
    for (const [x,w,z,h,n] of [[wing,21,-43.9,16.6,4],[end,18.2,-48.43,19,4]]) {
      const outer = x===end;
      brick.push(b(x,(h+3)/2,z+.46,w,h-3,.9,ochre));
      stone.push(b(x,1.33,z+.36,w,5.1,1.02,rock),b(x,3.78,z,w+.4,.36,.94,sandstone));
      for (const y of [4.09,8.44,13.68,h-1]) trim.push(b(x,y,z,w+.24,.19,.58,y===13.68?russet:rock));
      for (let i=0;i<n;i++) {
        const u = x+(i-1.5)*(outer?3.95:4.84);
        for (const k of sides) for (const y of [2.05,6.22,outer?15.84:10.86]) {
          const a = u+k*.81;
          trim.push(at(narrow,a,y,z-.27));
          const dark = y<3 || (i+Math.round(y)+s+(outer?1:0))%3===0;
          (dark?unlit:panes).push(b(a,y,z-.39,1.24,3.02,.05,blue));
          if (y>3) trim.push(b(a,y+1.27,z-.44,1.27,.36,.07,dark?0x494345:0x94816a));
        }
        if (outer) {
          trim.push(at(arch,u,11.26,z-.39));
          panes.push(at(pane,u,11.26,z-.24));
        } else {
          trim.push(b(u,14.33,z-.28,2.34,2.51,.17,iron));
          for (const k of sides) (i%3===1?panes:unlit).push(b(u+k*.52,14.34,z-.41,.91,2.36,.1,blue));
        }
      }
      if (!outer) {
        // The octagonal skirt reaches through the downhill side of the hip.
        roofs.push(at(turret,x+s*4,23,-31.1),dye(rod(1.52,1.25,3,x+s*4,20,-31.1,8),slate));
        trim.push(b(x-s*4,18,-41.84,3.44,2.12,3.96,slate),peak(4.26,2.37,6,green).translate(x-s*4,19.02,-44));
        for (const k of sides) {
          trim.push(at(tall,x-s*4+k*.61,18.77,-44.18));
          unlit.push(at(light,x-s*4+k*.61,18.77,-44.07));
        }
        continue;
      }
      // Project the gables through the eaves of the corner pavilions.
      brick.push(peak(9.25,7.9,10.3,ochre).translate(x,18.16,z-.55),b(x,16.33,z-.44,8.55,4.14,.35,ochre));
      trim.push(round(2.44,3,.32,russet).translate(x,17.78,z-1.02),
        round(2.1,2.83,0,iron).translate(x,17.78,z-.86),b(x,16.42,z-.97,.41,3.1,.36,buff));
      for (const k of sides) {
        trim.push(b(x+k*4.16,15.21,z-.54,.63,6.89,.74,russet),at(finial,x+k*4.16,18.54,z-.58));
        unlit.push(b(x+k*1.07,16.35,z-.92,1.57,2.41,.06,blue));
        trim.push(round(.98,0,.14,russet).translate(x+k*.95,17.77,z-1),
          b(x+k*2.78,11.12,z-.22,.21,6.34,.35,buff));
        for (let j=0;j<7;j++) trim.push(b(x+k*1.07,15.28+j*.35,z-1.02,1.55,.09,.11,iron));
      }
      for (let j=0;j<=4;j++) trim.push(b(x+(j-2)*3.95,9.09,z-.29,.29,9.48,.43,buff));
      roofs.push(at(turret,x,25.16,-32.22));
    }
  }
  // Warren Avenue wraps around the corner pavilion. The middle bay rises through the roof.
  const north = (g: THREE.BufferGeometry) => g.rotateY(Math.PI/2).translate(-47.2,0,-32.22);
  brick.push(north(b(0,11.38,.5,32.42,15.24,1,ochre)),north(b(0,12.85,-.31,9.4,12.52,.76,ochre)),
    north(peak(9.4,7.6,9.32,ochre).translate(0,19,-.69)));
  stone.push(north(b(0,1.42,.35,32.42,4.91,1.1,rock)),north(b(0,3.75,-.94,9.64,9.42,2.1,rock)),
    north(b(0,8.34,-1.04,10.05,.49,2.4,sandstone)),north(b(0,8.72,-1,9.83,.31,2.2,rock)));
  for (const y of [4.06,8.53,13.46,17.91]) trim.push(north(b(0,y,-.08,32.52,.19,.45,russet)));
  for (const s of sides) {
    const x = s*4.53;
    trim.push(north(b(x,14.13,-.72,.55,11.4,.6,russet)),north(at(finial,x,18.84,-.74)));
    for (let i=0;i<4;i++) {
      const u = s*(6.2+2.76*i);
      for (const y of [1.73,6.17,15.77]) {
        trim.push(north(at(narrow,u,y,-.29)));
        ((i+s+Math.floor(y))%3 ? unlit : panes).push(north(b(u,y,-.4,1.28,3.06,.08,blue)));
      }
      trim.push(north(at(warrenArch,u,11.34,-.35)));
      panes.push(north(at(warrenPane,u,11.34,-.21)));
    }
    for (const u of [1.04,3.04]) {
      trim.push(north(b(s*u,14.05,-.74,1.55,9.97,.23,iron)),north(b(s*u,13.65,-.96,1.77,.53,.43,russet)));
      for (const y of [11.24,16.47]) panes.push(north(b(s*u,y,-.89,1.36,4.45,.1,blue)));
      for (const y of [12.25,17.3]) trim.push(north(b(s*u,y,-.96,1.46,.14,.14,iron)));
    }
    stone.push(north(b(s*3.87,3.04,-2,.95,7.6,.48,rock)),north(b(s*3.87,6.82,-2.1,1.19,.33,.77,sandstone)),
      north(b(s*2.51,4.92,-2.12,1.01,.23,.51,sandstone)));
    trim.push(north(b(s*2.51,5.94,-2.01,.69,1.96,.14,iron)),north(b(s*2.51,5.94,-2.11,.09,2,.12,rock)));
    trim.push(north(b(s*.69,1.16,-2.16,1.33,2.49,.21,russet)),north(b(s*.18,1.07,-2.4,.08,.64,.11,sandstone)));
    panes.push(north(b(s*.69,1.37,-2.28,1.05,1.73,.08,blue)));
    lamps.push(north(b(s*2.84,3.15,-2.22,.32,.8,.46,0xffd68d)));
  }
  trim.push(north(round(.89,.13,.24,russet).translate(0,22.1,-.88)),north(b(0,21.46,-.73,.39,1.98,.16,iron)),
    north(round(1.61,2.61,0,iron).translate(0,2.51,-2.09)));
  for (let i=0;i<3;i++) stone.push(north(round(2.41-i*.28,2.85,.29,i===1?sandstone:rock,.53).translate(0,2.51,-2.65+i*.2)));
  stone.push(north(b(0,-.48,-2.65,6.2,.75,1.47,sandstone)),north(b(0,-.59,-3.56,6.4,.65,.46,rock)),
    north(b(0,4.98,-2.49,.49,.85,.57,sandstone)));
  // The path beside the pavilion ends at a smaller arched door.
  const side = (g: THREE.BufferGeometry) => g.rotateY(Math.PI/2).translate(-48.4,0,-14.43);
  stone.push(side(b(0,1.43,-.26,3.86,4.86,.63,rock)),side(b(0,3.93,-.32,4.06,.28,.92,sandstone)),
    side(round(1.58,2.2,.34,sandstone,.42).translate(0,1.93,-.93)),side(b(0,-.47,-.78,3.55,.6,1.23,sandstone)));
  trim.push(side(round(1.25,2.15,0,iron).translate(0,1.93,-.68)),side(b(0,1.92,-.77,2.5,.12,.18,russet)));
  for (const s of sides) panes.push(side(b(s*.56,1,-.7,.98,1.56,.09,blue)));
  // The rusticated entrance gives way to a paired arch, then six smaller lights and a three-window balcony.
  const centre = -1, depth = -43.04;
  stone.push(b(centre,3.01,depth,14.3,8.9,13.92,rock));
  brick.push(b(centre,21.89,depth,14.17,29.2,13.87,ochre));
  for (const [y,h,w,c] of [[7.34,.45,14.92,sandstone],[17.72,.31,14.61,rock],[31.45,.44,14.7,sandstone],[32.1,.26,14.66,russet],[36.55,.45,15.06,green]])
    trim.push(b(centre,y,depth,w,h,w-.28,c));
  roofs.push(prism(rect(15.7,15.42,centre,depth),36.6,46.7,slate,rect(.18,.18,centre,depth)),
    dye(rod(.094,.048,4.86,centre,46.67,depth),iron));
  for (let i=0;i<4;i++) {
    const turn = i*Math.PI/2, z = i%2?-7.1:-6.95;
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(centre,0,depth);
    brick.push(place(at(clockGable,0,36.05,z-.83)),place(b(0,34.89,z-.36,7.46,3.24,.96,ochre)));
    trim.push(place(at(clock,0,35.55,z-.74)));
    faces.push(place(at(dial,0,35.55,z-.74)));
    for (const s of sides) {
      trim.push(place(at(finial,s*3.75,35.25,z-.48)),place(b(s*3.75,34.42,z-.39,.46,3.81,.42,russet)));
      for (const k of [4.83,5.95]) {
        trim.push(place(at(tall,s*k,35.09,z-.23)));
        panes.push(place(at(light,s*k,35.09,z-.13)));
      }
    }
    for (const [n,y] of [[6,20.23],[3,28.49]]) for (let j=0;j<n;j++) {
      const x = (j-(n-1)/2)*1.6;
      trim.push(place(at(tall,x,y,z-.24)));
      (n===6 && (i+j)%3!==0 ? unlit : panes).push(place(at(light,x,y,z-.14)));
      trim.push(place(b(x,y-1.05,z-.24,.89,.09,.13,iron)));
    }
    trim.push(place(b(0,26.01,z-.64,5.27,.34,1.37,green)),place(b(0,26.78,z-1.19,5.21,.18,.22,green)));
    for (let j=-2;j<=2;j++) trim.push(place(b(1.06*j,25.48,z-.33,.28,.94,.65,green)));
    for (let j=-6;j<=6;j++) trim.push(place(b(j*.39,26.37,z-1.18,.1,.81,.12,green)));
  }
  for (const s of sides) {
    const x = centre+s*3.04;
    for (const k of sides) {
      trim.push(at(narrow,x+k*.82,9.42,-50.22));
      panes.push(b(x+k*.82,9.42,-50.34,1.24,3.02,.05,blue));
    }
    trim.push(at(arch,x,14.57,-50.51),round(2.37,6.51,.22,russet).translate(x,14.57,-50.23));
    panes.push(at(pane,x,14.57,-50.29));
  }
  trim.push(round(3.51,2.54,0,iron).translate(centre,3.1,-50.24),b(centre,2,-50.35,3.12,3.11,.22,russet));
  for (const s of sides) {
    trim.push(round(1.19,.05,.16,0x76614c).translate(centre+s*1.12,3.42,-50.55),
      b(centre+s*3.77,1.82,-50.98,.37,2.69,.54,sandstone),b(centre+s*3.77,3,-51.11,.67,.36,.67,rock));
    for (let i=0;i<3;i++) stone.push(b(centre+s*4.15,2.92+i*.14,-50.98,1.73,.15,.89-i*.09,sandstone));
  }
  for (let i=0;i<4;i++) stone.push(round(4.7-.37*i,2.9,.38,i%2?rock:sandstone,.46).translate(centre,3.1,-51.36+i*.31));
  for (const s of sides) {
    trim.push(b(centre+s*.73,2.08,-50.53,1.37,2.79,.24,iron),b(centre+s*.26,1.81,-50.75,.09,.63,.12,sandstone));
    panes.push(b(centre+s*.73,2.31,-50.69,1.12,1.91,.06,blue));
    stone.push(b(centre+s*5.14,2.71,-50.45,1.02,5.88,1.42,rock));
    lamps.push(dye(rod(.24,.24,.81,centre+s*5.11,3.03,-51.29),0xffde97));
  }
  for (let i=0;i<4;i++) stone.push(b(centre,-.11+i*.074,-52.64+.39*i,10.92,.88+i*.148,.41,sandstone));
  stone.push(b(centre,-.26,-53.71,10.94,.94,2.21,sandstone),b(centre,.15,-50.65,10.94,1.21,1.31,sandstone));
  return group(made(brick,'brick'),made(stone,'ashlar'),made(trim,'stone'),made(roofs,'slate'),walls.mesh(),
    lights(panes,0xffcb86),lights(faces,0xffdb94),lights(lamps,0xffbc65),made(unlit,'paint'));
}

export default [
  {
    name: 'Old Main', lat: 42.3550412, lon: -83.0672847, look: 67.6, clear: 36,
    frontage: { width: 0, noParking: 0, free: [[-1,-54,7],[-54,-31,6.2]], lights: [[-50,3,-32,41,11,-1,0,1,.74,.41],[-6,4,-52,31,11,0,-1,1,.74,.41],[4,4,-52,31,11,0,-1,1,.74,.41]] },
    body: [[[-48,41],[-18,39],[18,40],[36,39],[36,41.2],[44.5,49.8],[44.5,46.7],[47,46.7],[48,40],[48,14],[36,14],[36,16],[12,16],[12,-18],[28,-18],[28,-16],[45,-16],
      [45,-48],[27,-48],[27,-44],[6,-44],[6,-50],[4,-50],[4,-53],[-6,-53],[-6,-50],[-8,-50],[-8,-44],[-29,-44],[-29,-48],[-47.2,-48],[-47.2,-37],[-49.5,-37],[-49.5,-35.4],[-51,-35.4],[-51,-29],[-49.5,-29],[-49.5,-27.4],[-47.2,-27.4],[-47.2,-16],[-49.5,-16],[-49.5,-12.4],[-48.4,-12.4],[-48.4,15]]],
    build: main, move(o, _, night) {
      flood(o.children[0],night,0xffddac,.4,50);
      flood(o.children[1],night,0xffc786,.3);
      flood(o.children[2],night,0xffdcac,.25);
      flood(o.children[4],night,0xffdfb3,.15);
      shine(o.children[5],night,.12);
      shine(o.children[6],night,.79);
      shine(o.children[7],night,2.3);
    },
  },
] satisfies Landmark[];
