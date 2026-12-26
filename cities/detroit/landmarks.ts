import type { Landmark } from '../../src/landmarks';
import { ngon, rect } from '../../src/landmarks/kit';
import later, { from } from './later';

// Clear the entrance, podium and winter garden. Leave the map towers in place.
const center: Omit<Landmark,'build'|'late'> = {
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
  floor() {
    // Swing out of the Jefferson service lane and back into it at the other end.
    const f = {x:0,z:0,dx:1,dz:0}, curb = [26,-125,17,-117,12,-115,-18,-115,-23,-117,-32,-125];
    const drive = [-32,-125,26,-125,17,-117,12,-115,-18,-115,-23,-117];
    const front = [-32,-125,26,-125,26,-101,-32,-101], back = [-90,92,93,92,93,97,-90,99];
    const slab = (p:number[],rgb:number,up:number,kind=1) => ({p,rgb,kind,f,up,clear:true});
    const slabs = [slab(drive,0x545455,.04,0),slab([-18,-115,12,-115,12,-114.7,-18,-114.7],0xdcb566,.16,10),
      slab([-21,-115,15,-115,15,-104,-21,-104],0x807e77,.16),
      slab(front,0xb0a896,.16)];
    for (let x=-18;x<12;x+=5) slabs.push(slab([x,-120,x+2,-120,x+2,-119.88,x,-119.88],0xe4dfca,.05,4));
    const kerbs = [{p:curb,up:Array(6).fill(.16),rgb:0xd5c9b3}];
    // A wide landing and seven treads down to the Atwater sidewalk.
    const steps = [-20,93,18,93,18,99.4,-20,99.4];
    for (let i=0;i<7;i++) {
      const z=99.4-i*.55, h=.2+i*.145;
      slabs.push(slab([-20,i===6 ? 93 : z-.55,18,i===6 ? 93 : z-.55,18,z,-20,z],0xbcb6aa,h));
      kerbs.push({p:[-20,z,18,z],up:[h,h],rgb:0x8a837b});
    }
    slabs.push(slab(back,0xb0a896,.06));
    return { x:0,z:0,own:[front,back,steps],kerbs,slabs };
  },
};

// Metres along the river, at the quay railing and at the inland edge of the walk.
// Make room for the old dock and the bend where the cycleway turns inland.
function riverWalk(): Omit<Landmark,'build'|'late'> {
  const bank = [[-524,19.8,11],[-363,16,7.2],[-301.65,13.65,3],[-290.8,2.1,-5.6],[-271,1.61,-5.6],[-182,2.57,-4.3],
    [-130,3.2,-5.6],[-107,2.46,-6.6],[-106,4.43,-6.6],[14,5.2,-5],[14.2,6.6,-5],[83,6.83,-4],
    [96,4.33,-4],[133,3.4,-5],[390.6,-6.1,-15],[404,-13.2,-22.4],[418,-14,-22.4],[476,-16.9,-24],
    [510,-14.9,-24],[540,-15.5,-25],[556,-15.8,-30],[565,-15.9,-38.4],
    // Follow the cross-path to the water, then narrow to the path through the park.
    [570.1,-16.5,-38.9],[572,-16.65,-19.4],[580,-16.5,-19.4],[586.36,-12.76,-19.4]];
  const at = (x: number, side = 1) => {
    const i = bank.findIndex(p=>p[0]>=x);
    if (i<=0) return bank[i===0 ? 0 : bank.length-1][side];
    const a=bank[i-1], b=bank[i];
    return a[side]+(b[side]-a[side])*(x-a[0])/(b[0]-a[0]);
  };
  const poles = Array.from({length:45},(_,i)=>-516+i*24).filter(x=>x!==-300);
  const beds = poles.filter((x,i)=>i%2===0 && (x<-305 || x>-163));
  const places = (xs: number[], offset: number) => xs.map(x=>[x+offset,at(x+offset,2)+.82]);
  const lamps = places(poles,0), seats = places(beds,4), gardens = places(beds,-4);
  const blocks = (row: number[][],w: number,d: number) => row.map(([x,z]): [number,number][] =>
    [[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]]);
  return {
    name:'Detroit RiverWalk', lat:42.327924, lon:-83.0387378, look:340,
    body:[...blocks(lamps,.13,.13),...blocks(seats,1.05,.32),...blocks(gardens,1.8,.58),
      ...bank.slice(1).map(([x,z],i): [number,number][]=>[[bank[i][0],bank[i][1]],[x,z]])],
    frontage:{ width:0,noParking:0,
      lights:lamps.map(([x,z])=>[x,4.3,z,85,15,0,0,1,.82,.58]),
      free:Array.from({length:139},(_,i)=>{
        const x=i*8-524, a=at(x), b=at(x,2);
        return [x,(a+b)/2,Math.hypot((a-b)/2,4)+.4];
      }) },
    floor() {
      const own = bank.slice(1).map(([x,z,b],i)=>{
        const [u,v,a]=bank[i];
        return [u,a,x,b,x,z+.1,u,v+.1];
      });
      const slabs = own.flatMap(p=>{
        const [u,a,x,b,,z,,v]=p, f={x:0,z:0,dx:1,dz:0};
        const slab = (p:number[],rgb:number) => ({p,rgb,kind:1,f,up:.08,clear:true});
        return [slab([u,a,x,b,x,b+1.57,u,a+1.57],0x918578),
          slab([u,v-1.15,x,z-1.15,x,z,u,v],0xc1aa8b),slab(p,0xc2bcb1)];
      });
      // Leave a verge between the cycleway by the lot and the concrete walk.
      for (const [a,b] of [[414,418],[418,476],[476,510],[510,540],[540,547]]) {
        const u=at(a,2), v=at(b,2), p=[a,u-1.1,b,v-1.1,b,v,a,u];
        own.push(p);
        slabs.push({p,rgb:0x778340,kind:2,f:{x:0,z:0,dx:1,dz:0},up:.08,clear:true});
      }
      return {x:0,z:0,own,slabs,kerbs:[]};
    },
  };
}

export default [
  ...later,
  // campus
  ...from(() => import('./places/campus'), 1100, {
    name: 'Campus Martius', lat: 42.331553, lon: -83.046553, look: 359.5, clear: 3,
    spots: [[0.4, 24.7, 3], [0, -28.2, 3], [0.1, -52.5, 3]],
    frontage: { width: 18, noParking: 12.8, free: [[0, 0, 12.8], [0, -26, 10], [0, -41, 10]],
      lights: [[0, 3, 0, 65, 15, 0, 0, 0.48, 0.83, 1], [0.4, 3, 30, 60, 12, 0, 0, 1, 0.62, 0.3],
        [-8.6, 6.3, -43, 85, 17, 0, 0, 1, 0.81, 0.52], [8.6, 6.3, -21, 85, 17, 0, 0, 1, 0.81, 0.52]] },
    floor() {
      // The rink becomes a single close-cut lawn in summer. The apron continues under the shell.
      const apron = [-15.4,-55, 11,-55, 13.5,-47, 13.5,-10, -15.4,-10];
      const north = [-24,-61, 10,-61, 11,-55, -24,-55];
      const panel = (p: number[], rgb: number, kind: number) =>
        ({ p, rgb, kind, f: { x: 0, z: 0, dx: 1, dz: 0 }, up: .04, clear: true });
      const rink = (r: number) => [-8-r,-49-r, 5+r,-49-r, 8+r,-46-r, 8+r,-15+r, -8-r,-15+r];
      return { x: 0, z: 0, own: [apron, north], kerbs: [], slabs: [
        panel(rink(0), 0x79994a, 2.125), panel(rink(.32), 0xd5c9b2, 7), panel(apron, 0xb1ada6, 1),
        { ...panel(north, 0xb1ada6, 1), up: [.19,.19,.04,.04] },
      ] };
    },
    body: [
      [[-8.9,-9.1],[8.9,-9.1],[8.9,9.1],[-8.9,9.1]], [[-5.7,20],[6.5,20],[6.5,29],[-5.7,29]],
      Array.from({ length: 8 }, (_, i): [number, number] => {
        const a = Math.PI / 8 + i * Math.PI / 4;
        return [7.5 + 3.1 * Math.cos(a), 42 + 3.1 * Math.sin(a)];
      }),
      ...[-1, 1].flatMap(s => [
        [4*s,-55,.24],[4*s,-49.7,.24],[6*s,-36.2,.1],[6*s,-28.2,.1],[6*s,-20.2,.1],
        [8.6*s,-43,.43],[8.6*s,-32,.43],[8.6*s,-21,.43],[.4+8*s,17.2,.13],[.4+8*s,31,.13],
      ]).map(([x,z,r]): [number, number][] => [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]]),
      ...[-8, 8].flatMap(x => [-38.8, -16.5].map((z): [number, number][] => [[x-1.15,z-.5],[x+1.15,z-.5],[x+1.15,z+.5],[x-1.15,z+.5]])),
    ],
  }),
  ...from(() => import('./places/arenas'), 1150, {
    name: 'Little Caesars Arena', lat: 42.341, lon: -83.055, look: 330, clear: 89,
    spots: [[72,71,21],[-48,82,13],[79,-48,9]],
    body: [[[-74,-91],[59,-91],[59,-62],[75,-66],[82,-32],[82,-27],[76,85],[62,85],[58,67],
      [40,71],[40,80],[15,87],[-72,87],[-72,76],[-61,73],[-73,26]]],
    floor() {
      // The sidewalk angles away from the north doors. Follow its back edge into the corner.
      const wood = [74,-66,91.5,-66,88,-16,80,-16], henry = [13,76,58,66,63,89,16,94];
      const slope = [74,-72,91.5,-72,91.5,-66,74,-66];
      const slab = (p:number[],up:number|number[],dx:number,dz:number,rgb=0xa9a69f,kind=1) =>
        ({p,up,rgb,kind,f:{x:0,z:0,dx,dz},clear:true});
      return {x:0,z:0,own:[wood,slope,henry],kerbs:[
        {p:[74,-72,74,-66],up:[.026,.19],rgb:0xb2aca3},
        {p:[91.5,-72,91.5,-66],up:[.19,.19],rgb:0xb2aca3},
      ],slabs:[
        slab(slope,[.026,.026,.19,.19],.98,-.202),
        slab([78,-51,80,-51.4,84,-32,82,-31.6],.19,.98,-.202,0x8f5745,13.0625),
        slab(wood,.19,.98,-.202),
        slab([40,73,58.5,69,58.8,70.4,40.3,74.4],.026,.977,-.211,0x8f5745,13.0625),
        slab(henry,.026,.977,-.211,0xada59c),
      ]};
    },
    frontage: {width:0,noParking:0,free:[[49,73,9],[82,-48,10],[72,87,8]],
      lights:[[49,4,73,66,14,0,0,1,.65,.34],[81,5,67,44,12,0,0,1,.69,.37],[82,5,-48,72,14,0,0,1,.7,.36]]},
  }, {
    name: 'Ford Field', lat: 42.33995, lon: -83.0456, look: 334, clear: 104,
    spots: [[7,119,14]],
    body: [[[-122,-102],[-104,-102],[-104,-115],[-77,-115],[-77,-124],[-64,-124],[-64,-118],[-11,-118],
      [-11,-129],[6,-129],[6,-118],[57,-118],[57,-124],[74,-124],[74,-119],[121,-119],[121,119],
      [94,119],[94,155],[60,155],[60,125],[31,125],[31,133],[16,133],[16,155],[-19,155],[-19,128],
      [-31,128],[-31,155],[-113,155],[-113,141],[-108,141],[-108,119],[-88,119],[-88,109],
      [-98,104],[-107,97],[-112,89],[-115,78],[-114,63],[-122,63]]],
    floor() {
      // Carry the raised walk around Gate A, easing down to the plaza beyond the last curb.
      const walk = [-125,80,-102,80,-102,94,-125,94], ramp = [-123.25,94,-102,94,-102,100,-123.25,100];
      const slab = (p:number[],up:number|number[]) => ({p,up,rgb:0xa9a69f,kind:1,f:{x:-123,z:94,dx:1,dz:0},clear:true});
      return {x:0,z:0,own:[walk,ramp],kerbs:[{p:[-123.25,100,-123.25,94],up:[.19,.19],rgb:0xb2aca3}],
        slabs:[slab(walk,.19),slab(ramp,[.19,.19,.026,.026])]};
    },
    frontage: {width:0,noParking:0,free:[[-124,-47,4],[-124,-14,4],[-124,18,4],[-124,51,4],[-129,95,6],[-119,71,7],[-117,87,10],[-105,103,9],[-92,111,8]],
      lights:[[-119,4,73],[-116,4,88],[-107,4,100],[-95,4,108]].map(([x,y,z])=>[x,y,z,47,11,0,0,1,.78,.54])},
  }),
  // Belle Isle
  ...from(() => import('./places/aquarium'), 730, {
    name: 'Belle Isle Aquarium', lat: 42.3363056, lon: -82.9851841, look: 342.3, clear: 12,
    frontage: { width: 0, noParking: 0, level: [0,0,9,41], free: [[0,-42,9]],
      lights: [-2,2].map(x => [x,4,-41,36,10,0,-1,1,.8,.52]) },
    body: [rect(13.2,77),rect(14.5,8.4,0,-34.8),rect(18.6,18,0,-4),rect(5.3,14,11.9,-4),
      rect(23,10.5,.6,28.3),rect(16,5.4,.4,36.1),rect(4.6,1.3,0,-39.6)],
  }),
  ...from(() => import('./places/conservatory'), 970, {
    name: 'Belle Isle Conservatory', lat: 42.3362496, lon: -82.9855809, look: 252.3, clear: 17,
    spots: [[-24,0,13],[24,0,13],[0,17,6]],
    frontage: { width: 0, noParking: 0, level: [0,-26,39,38],
      free: [[-30,-6,12],[30,-6,12],[0,-15,23],[0,-43,22],[0,-71,22],[0,-104,22],[0,-136,22]],
      lights: [-31,-5,5,31].map(x => [x,3.3,Math.abs(x)<10 ? -17 : -7,36,11,0,-1,1,.81,.52]) },
    body: [ngon(11,32),rect(10,7,0,-13),rect(52.4,9.9),rect(22.4,9.8,0,17),rect(9.8,14,0,16.8),
      ...[-1,1].flatMap(s => [rect(9.84,12.8,s*31),rect(5.5,9.68,s*38.55)])],
  }),
  ...from(() => import('./places/scott'), 1100, {
    name: 'Belle Isle · Scott Fountain', lat: 42.3350274, lon: -82.9993271, look: 334, clear: 3,
    frontage: { width: 0, noParking: 0, level: [0, 0, 18, 18],
      lights: [[12,0],[-12,0],[0,12],[0,-12]].map(([x,z]) => [x, 1.2, z, 45, 11, 0, 0, .62, .88, 1]) },
    body: [ngon(18.3,64)],
  }),
  ...from(() => import('./places/renaissance'), 1250, center),
  ...from(() => import('./places/crowns'), 4600, {
    name: 'Renaissance Center lights', lat: 42.3289835, lon: -83.039758, look: 330.5, roaming: true,
  }),
  ...from(() => import('./places/riverwalk'), 1160, riverWalk()),
  ...from(() => import('./places/guardian'), 1800, {
    name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240,
  }),
] satisfies Landmark[];
