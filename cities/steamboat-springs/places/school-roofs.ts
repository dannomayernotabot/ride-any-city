import { box, dye, made, prism, rect, type P2, type Parts } from '../../../src/landmarks/kit';

const seam=0x38444b, slate=0x4a5e6b, blue=0x536879;

// Flashing covers the parapet of the mapped block. The long wings have shallow folded roofs.
function deck(p:Parts,ring:P2[],y:number) {
  p.push(prism(ring,y-.45,y,0x3c4b53));
  for(const [i,[x,z]] of ring.entries()){
    const [u,v]=ring[(i+1)%ring.length];
    p.push(dye(box(Math.hypot(u-x,v-z)+.26,.24,.52).rotateY(-Math.atan2(v-z,u-x)).translate((x+u)/2,y-.05,(z+v)/2),seam));
  }
}
function wing(p:Parts,x:number,z:number,w:number,d:number,y:number,rise:number,colour:number) {
  const run=d/2, a=Math.atan2(rise,run);
  p.push(prism(rect(w,d,x,z),y-.2,y+rise,colour,rect(w,.01,x,z)),
    dye(box(w+.37,.16,.4,x,y+rise+.1,z),0x829197));
  for(const s of [-1,1]){
    const slope=(width:number,h:number,u:number)=>box(width,h,Math.hypot(run,rise)+.26)
      .rotateX(s*a).translate(u,y+rise/2+.035,z+s*run/2);
    p.push(dye(slope(w+.3,.17,x),colour));
    const bays=Math.round(w/2.5);
    for(let i=0;i<=bays;i++)p.push(dye(slope(.065,.26,x+w*(i/bays-.5)),seam));
  }
}

export function soda() {
  const p:Parts=[], y=8.96;
  deck(p,[[-30,9.5],[-30,7],[-37.7,6.7],[-37.7,-4.1],[-49,-4],[-49,-29],[-25.8,-29],[-25.5,-35],[10.3,-35],
    [10.3,-29],[33.2,-29],[33.3,-5.7],[37.9,-5.8],[38,9.4],[35.2,9.4],[35.3,32.2],[1.2,32],[1.4,24.3],[-25.9,24.1],
    [-25.8,12.6],[-28.5,12.6],[-28.5,9.5]],y);
  wing(p,-37.3,-16.5,23.2,24.9,y,1.5,slate);
  wing(p,-7.6,-31.9,35.6,6,y,.78,0x475663);
  wing(p,3.6,-10.8,58.7,35.7,y,2.2,blue);
  wing(p,4.7,15.92,60.7,16.3,y,1.25,slate);
  wing(p,18.2,28.08,33.9,7.7,y,.77,blue);
  // The pale central hall and the narrow strip over the cross corridor.
  p.push(prism(rect(23,20,-11.7,-15.9),y,y+2.52,seam),prism(rect(23.7,20.7,-11.7,-15.9),y+2.5,y+3.68,0x9ca8a7,rect(18,14,-11.7,-15.9)),
    dye(box(15.2,.17,10.6,-11.7,y+3.75,-15.9),0x919fa2),dye(box(63,.56,1.13,5.9,y+.31,7.29),0xa0adb1));
  for(let i=-3;i<=3;i++)p.push(dye(box(.14,.26,10.72,-11.7+i*2.5,y+3.81,-15.9),0x727b7f));
  return made(p,'copper');
}

export function high() {
  // The map steps down a storey along the south wall of the main hall.
  const p:Parts=[], y=8.55, low=5.25;
  deck(p,[[-50.2,10.2],[-50.1,7.8],[-78.8,7.7],[-78.7,-20],[-59.6,-20.1],[-59.5,-32.4],[-49.5,-32.2],[-46,-37.7],
    [-40.7,-42],[-34.8,-44.9],[-26.3,-46.9],[1.4,-46.8],[1.5,-45.5],[13.7,-45.4],[13.5,-38.1],[31.2,-38.2],[30.8,-35.9],
    [73.1,-35.7],[73.1,10.2]],y);
  deck(p,[[-50.2,10.2],[73.1,10.2],[73.1,12],[80.4,11.8],[80.2,37.2],[73,39.7],[64,41.3],[63.8,37.2],[46.1,37.3],
    [46.1,22.3],[31.1,22.3],[31.2,25.9],[-8.7,25.7],[-8.6,48],[-37.2,48.3],[-37.1,19.7],[-50.3,19.6]],low);
  wing(p,-64.4,-6.2,28.2,27.2,y,1.14,0x404d58);
  // The arc by the north car park stays visible around the end of this ridge.
  wing(p,-13.7,-32.1,54.1,19.8,y,1.36,0x485965);
  wing(p,-31.1,-5.73,37.4,31.45,y,2.05,0x495761);
  wing(p,9.13,-5.72,42.7,31.5,y,1.75,0x414f5a);
  wing(p,51.9,-12.77,41.9,45.4,y,3.32,slate);
  wing(p,-22.9,29.32,28.2,37.2,low,1.74,0x445460);
  wing(p,11.25,17.95,39.3,15.1,low,1.02,0x53636a);
  wing(p,63.1,24.6,33.7,24.8,low,1.57,0x4f5d66);
  return made(p,'copper');
}
