import type { Landmark } from '../../src/landmarks';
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
  ...from(() => import('./places/renaissance'), 1250, center),
  ...from(() => import('./places/riverwalk'), 1160, riverWalk()),
  ...from(() => import('./places/guardian'), 1800, {
    name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240,
  }),
] satisfies Landmark[];
