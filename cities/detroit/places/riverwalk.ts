import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, lathe, lights, made, rod, shine, type Parts } from '../../../src/landmarks/kit';
import { Act, dress, type Dress } from '../../../src/scene/people';

type At = (x: number, side?: number) => number;
type World = Parameters<NonNullable<Landmark['visit']>>[5];
type Height = (x: number,z: number) => number;
const iron = 0x354046, silver = 0x9ca6a9, oak = 0x965c36, ash = 0xb27648, pi = Math.PI;
const block = (w: number,h: number,d: number,x: number,y: number,z: number,c: number) => dye(box(w,h,d,x,y,z),c);
const fish = [-457,-388,-249,-68,54,168,267,362,423,502];

// The map's ironwork stops at different posts as the shore and road tiles
// arrive. Read the top rails once per tile, in metres along this bank.
function panels(o: THREE.Group, at: At) {
  const cache = new WeakMap<Float32Array,number[][]>();
  return (world: World, bank: number[][]) => {
    const c = Math.cos(o.rotation.y), s = -Math.sin(o.rotation.y), p = o.position;
    const tiles = new Set(bank.map(([x,z])=>world.tile(p.x+c*x-s*z,p.z+s*x+c*z)));
    const rails: number[][] = [];
    for (const tile of tiles) {
      if (!tile) continue;
      const { bits, bitStarts, x, z } = tile.data;
      let found = cache.get(bits);
      if (!found) {
        found = [];
        const end = (i:number) => {
          const a=x+bits[i]-p.x, b=z+bits[i+2]-p.z;
          return [c*a+s*b,c*b-s*a,bits[i+1]-p.y-1.02];
        };
        // Thin bars in the second half of the trim index. Skip uprights.
        for (let i=9*bitStarts[bitStarts.length>>1];i<bits.length;i+=9) {
          if (bits[i+8]!==0x2c3134 || bits[i+6]>.031) continue;
          const a=end(i), b=end(i+3), x=(a[0]+b[0])/2;
          if (x < bank[0][0] || x > bank[bank.length-1][0] || Math.abs((a[1]+b[1])/2-at(x))>1.2) continue;
          found.push(a[0]<b[0] ? [...a,...b] : [...b,...a]);
        }
        cache.set(bits,found);
      }
      rails.push(...found);
    }
    return rails.sort((a,b)=>a[0]-b[0]);
  };
}

// The same 12 cm pickets and rings as the quay, including on short returns.
function ironwork() {
  const m = new THREE.MeshStandardMaterial({color:0x202124,side:THREE.DoubleSide,transparent:true,depthWrite:false});
  m.forceSinglePass=true;
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 gate;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n gate=vec2(position.x*length(instanceMatrix[0].xz),position.y);');
    shader.fragmentShader = 'varying vec2 gate;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`
      vec2 e = fwidth(gate)*.7+.0001;
      float picket = abs(mod(gate.x,.12)-.06)-.007;
      float rail = min(abs(gate.y-.06), min(abs(gate.y-.78),abs(gate.y-.95)))-.013;
      float ring = abs(length(vec2(mod(gate.x,.36)-.18,gate.y-.42))-.12)-.007;
      float gap = min(min(picket,ring)/e.x,rail/e.y);
      diffuseColor.a = mix(1.-smoothstep(-1.,1.,gap),.3,smoothstep(.03,.09,e.x));`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1.02).translate(.5,.51,0),m);
  mesh.receiveShadow=true;
  return mesh;
}

function furniture(bank: number[][], at: At, lamps: number[][], seats: number[][], gardens: number[][]) {
  const o = new THREE.Group(), fit: ((y: Height)=>void)[] = [];
  const rails = panels(o,at), spans: number[][] = [], posts: number[][] = [];
  // Full length at one panel per five metres, plus the bends.
  function row(source: THREE.Mesh, places: number[][], limit=places.length) {
    const m = new THREE.InstancedMesh(source.geometry,source.material,limit);
    m.castShadow = source.castShadow; m.receiveShadow = source.receiveShadow;
    m.userData = source.userData; o.add(m);
    fit.push(y=>{
      const a = new THREE.Matrix4();
      m.count=places.length;
      places.forEach(([x,z,h,u,v,k],i)=>{
        a.makeTranslation(x,h ?? y(x,z),z);
        if (places===spans) {
          const dx=u-x, dz=v-z, len=Math.hypot(dx,dz);
          a.elements[0]=dx; a.elements[1]=k-h; a.elements[2]=dz;
          a.elements[8]=-dz/len; a.elements[10]=dx/len;
        }
        m.setMatrixAt(i,a);
      });
      m.instanceMatrix.needsUpdate=true; m.computeBoundingBox(); m.computeBoundingSphere();
    });
  }
  row(made([
    lathe([[.19,-.16],[.19,.09],[.14,.14],[.13,.73],[.09,.84],[.065,4.08],[.14,4.15]],silver,8),
    lathe([[.14,4.09],[.16,4.2],[.12,4.25]],iron,10),
    lathe([[.24,4.57],[.32,4.63],[.32,4.67],[.18,4.71],[0,4.72]],iron,12),
    block(1,.044,.075,.45,3.43,0,silver),
    dye(bar([0,3.18,0],[.46,3.42,0],.023,.023,4),silver),
  ],'paint'),lamps);
  row(lights([lathe([[.12,4.19],[.215,4.58],[.25,4.6]],0xffedce,10)],0xffe0a2),lamps);
  const slats: Parts = [], frames: Parts = [];
  for (let i=0;i<5;i++) slats.push(block(2.13,.059,.092,0,.45,.22-i*.107,i%2?ash:oak));
  for (let i=0;i<4;i++) slats.push(block(2.13,.084,.052,0,.56+i*.1,-.22-.02*i,i%2?oak:ash));
  for (const x of [-.79,.79]) frames.push(block(.095,.54,.22,x,.14,0,iron),block(.096,.084,.58,x,.38,0,iron),
    dye(bar([x,.35,-.19],[x,.91,-.31],.038,.038,5),iron),
    block(.06,.25,.06,x,.54,.17,iron),block(.068,.056,.43,x,.67,-.01,iron));
  row(made(slats,'wood'),seats); row(made(frames,'paint'),seats);
  row(made([block(3.56,.57,1.06,0,.15,0,0x998e7c),block(3.66,.105,1.16,0,.48,0,0xc8bfae),
    block(3.41,.03,.91,0,.54,0,0x44352b)],'concrete'),gardens);
  const tufts: Parts = [];
  for (let i=0;i<77;i++) {
    const x=1.57-i%19*.174, z=.31*Math.sin(i*2.5), h=.22+.25*Math.cos(x*4)**2+.09*Math.sin(i);
    tufts.push(dye(new THREE.OctahedronGeometry(1).scale(.135,h*.73,.15).rotateZ(.56*Math.sin(i*9))
      .translate(x,.53+h*.43,z),[0x7e853c,0x475a26,0x879742,0x906629,0x697a39][i%5]));
    if (i%3===0) tufts.push(dye(new THREE.OctahedronGeometry(.073).translate(x,.54+h,z),i%2?0xce7022:0xb54423));
  }
  row(made(tufts,'grass'),gardens);
  // Low fans of grass along the parking lot leave the view open from the seats.
  const blades: Parts = [];
  for (let i=0;i<156;i++) {
    const a=i*2.4, root=Math.floor(i/12), x=root*.29-1.74, z=.1*Math.sin(root*9);
    const h=.46+.18*Math.cos(root)+.21*Math.sin(a*7), dx=.33*Math.cos(a), dz=.26*Math.sin(a);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([
      x+dz*.28,-.04,z-dx*.28,x-dz*.28,-.04,z+dx*.28,x+dx,h,z+dz],3));
    g.computeVertexNormals();
    blades.push(dye(g,[0x72772e,0xa29044,0x495620,0x92963e,0x58672c][i%5]));
  }
  row(made(blades,'grass'),[417,422,427,436,441,450,456,461,469,477,482,489,494,501,509,514,522,530,535,544]
    .map(x=>[x,at(x,2)-.55]));
  row(made([block(1,1.5,.58,.5,-.756,0,0xb8ad9e)],'concrete'),spans,256);
  row(made([block(1,.06,.064,.5,1.02,0,iron)],'paint'),spans,256);
  row(made([block(.07,1.19,.075,0,.47,0,iron)],'paint'),posts,512);
  row(ironwork(),spans,256);

  const line = made([dye(bar([0,.87,.14],[0,1.23,.63],.026,.02,6),oak),
    dye(bar([0,1.23,.63],[0,2.38,2.55],.019,.009,6),iron),
    dye(bar([0,2.38,2.55],[0,2.49,2.95],.01,.006,5),iron),
    dye(bar([0,2.49,2.95],[0,-5,4.3],.004,.003,3),silver),
    dye(rod(.066,.066,.11,0,1,.48,8),silver),
    dye(rod(.14,.17,.3,.48,0,.12,9),0x42626a),dye(rod(.176,.176,.025,.48,.29,.12,9),silver)],'paint');
  row(line,fish.map(x=>[x,at(x)-.75]));
  o.userData.place = (world:World,y:Height)=>{
    spans.length=posts.length=0;
    const rim = ([x,z]:number[]) => [x,z,y(x,z)+.06];
    let last = rim(bank[0]);
    function link(b:number[]) {
      const a=last, n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/5);
      if (Math.hypot(b[0]-a[0],b[1]-a[1])<.04) return;
      posts.push(a);
      for (let i=1;i<=n;i++) {
        const end = a.map((v,j)=>v+(b[j]-v)*i/n);
        spans.push([...last,...end]); posts.push(end); last=end;
      }
    }
    function join(b:number[]) {
      for (const bend of bank) if (bend[0]>last[0]+.5 && bend[0]<b[0]-.5) link(rim(bend));
      link(b);
    }
    for (const r of rails(world,bank)) {
      if (r[3]<=last[0]) continue;
      if (r[0]>=last[0]-.06) join(r.slice(0,3));
      last=r.slice(3);
    }
    join(rim(bank[bank.length-1]));
    fit.forEach(f=>f(y));
  };
  return o;
}

function visitors(o: THREE.Object3D, world: World, at: At) {
  const c = Math.cos(o.rotation.y), s = -Math.sin(o.rotation.y);
  const folk: World['bystanders'][number] = { x:o.position.x,z:o.position.z,bodies:[] };
  const guests: { suit: Dress; act: Act }[] = [];
  world.bystanders.push(folk);
  o.addEventListener('removed',()=>{
    const i=world.bystanders.indexOf(folk);
    if (i>=0) world.bystanders.splice(i,1);
  });
  let time=0;
  folk.show = (dt,{crowd,chill},me)=>{
    folk.bodies.length = 0;
    if (!o.visible || !crowd.cast.length) return;
    const rx = me.x-o.position.x, rz = me.z-o.position.z, u = c*rx+s*rz;
    if (u < -590 || u > 630 || Math.abs(c*rz-s*rx-at(u))>72) return;
    folk.x = me.x; folk.z = me.z;
    function person(id: number,x: number,z: number,angle: number,speed=0) {
      const X = o.position.x+c*x-s*z, Z = o.position.z+s*x+c*z, d = Math.hypot(X-me.x,Z-me.z);
      if (d>53) return;
      const y = world.land(X,Z)+.08;
      if (d<5) folk.bodies.push(X,Z,.21);
      if (!crowd.sees(X,y,Z,.5)) return;
      if (!guests[id]) {
        const who = (id*7+Math.floor(id/3))%crowd.cast.length;
        const suit = dress((id*.638+.25)%1,crowd.cast[who],who,chill);
        if (!speed) { suit.size=1; suit.kit=0; }
        guests[id] = {suit,act:new Act((id*.32)%1,!speed ? 'clasp' : id%3 ? 'stroll' : 'walk')};
      }
      const {suit,act} = guests[id];
      act.step(dt,speed*dt/(crowd.cast[suit.who].stride*suit.size));
      crowd.put(suit,act,X,y,Z,angle-o.rotation.y,Math.max(d, d<6?9:18),.17*Math.sin(time+id));
    }
    fish.forEach((x,i)=>person(i,x,at(x)-.75,pi));
    // A return loop on the inland side of the path, leaving the middle to bikes.
    for (let i=0;i<47;i++) {
      const speed = 1.15, r = .68, leg = 1060+pi*r, phase = (time*speed+45*i+14*Math.sin(i))%(2*leg);
      const dir = phase<leg ? 1 : -1, t = phase%leg, turn = Math.max(0,t-1060)/r;
      const x = 20+dir*(Math.min(t,1060)-530+r*Math.sin(turn));
      if (Math.abs(x-u)>55) continue;
      const slope = (at(x+1,2)-at(x-1,2))/2;
      person(i+fish.length,x,at(x,2)+2.88+r*dir*Math.cos(turn),dir*pi/2+Math.atan(slope)-turn,speed);
    }
  };
  return (t:number)=>{time=t;};
}

// Metres along the river, at the quay railing and at the inland edge of the walk.
// Make room for the old dock and the bend where the cycleway turns inland.
function riverWalk(): Landmark {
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
    build:()=>furniture(bank,at,lamps,seats,gardens),
    move(o,_,night) { shine(o,night,4); },
    visit(o,time,_,x,z,world) {
      // The water grid overlaps the quay. Anchor the posts to the same
      // ground as the paving, not the water surface returned by fit.
      if (o.userData.version!==world.version) {
        const c=Math.cos(o.rotation.y), s=-Math.sin(o.rotation.y), p=o.position;
        o.userData.place(world,(x:number,z:number)=>{
          const X=p.x+c*x-s*z, Z=p.z+s*x+c*z;
          return world.tile(X,Z) ? world.land(X,Z)-p.y+.08 : 0;
        });
        o.userData.version=world.version;
      }
      if (Math.hypot(x,z)<680) (o.userData.folk ??= visitors(o,world,at))(time);
      return false;
    },
  };
}

export default [riverWalk()];
