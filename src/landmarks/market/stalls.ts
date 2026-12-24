import * as THREE from 'three';
import { hash, tint } from '../../shared/geo';
import { bay, grade } from '../pikeplace';
import type { P3 } from '../kit';
import { Batch, cream, finish, iron, teal, type Tick } from './batch';
import { Cards } from './cards';
import { Shape } from './shape';
import { Stock, skin } from './stock';

const stock = [
  ['TOMATOES','$3 lb',0xde2716],['NAVEL','$2 lb',0xff9313],['PEPPERS','$4 lb',0xc91412],
  ['LEMONS','3 / $2',0xffcd1a],['AVOCADOS','$2 ea',0x414323],['ASPARAGUS','$5 lb',0x628339],
  ['RHUBARB','$4 lb',0xaa2f31],['GRAPES','$3 lb',0x91ad3b],['BERRIES','$5 box',0xc22440],
  ['CORN','2 / $3',0xeabb47],['MUSHROOMS','$7 lb',0xc8ad86],['CHERRIES','$6 lb',0x871d32],
] as const;

function tomato() {
  const b = new Shape();
  b.sweep(4,7,0xffffff,(t,a)=>{
    const r=Math.sin(t*Math.PI)*(1+0.08*Math.sin(4*a));
    return [r*Math.cos(a),[-0.78,-0.62,0.03,0.77,0.69][Math.round(t*4)],r*Math.sin(a)];
  },true);
  return b.geo();
}

function blossom(lily: boolean) {
  const b = new Batch();
  for(let i=0; i<(lily ? 6:19); i++) {
    const a = i*2.4, r = lily ? 1 : 1-i*0.029, k = i%3 ? 0xfff8df : 0xe7c6ae;
    const petal=(angle: number,l: number,h: number): P3 => [Math.cos(angle)*l,Math.sin(angle)*l,h];
    const w = lily ? 0.42 : 0.32, h = lily ? -0.38 : -i*0.024;
    const tip=petal(a,r,h), root=petal(a,0.081,-0.21);
    const l=petal(a+w,r*0.7,h+0.21), q=petal(a-w,r*0.7,h+0.21);
    b.quad(k,root,l,tip,q);
  }
  b.spin(0xffcc4b,0,0,-0.41,[[0,-0.19],[0.21,0],[0,0.19]],6);
  const g = b.geometry(false); g.computeVertexNormals(); return g;
}

function window(b: Batch, x: number, y: number) {
  b.gain = 10;
  for(let i=0;i<3;i++) {
    const z=6.55,l=x-3.71+2.47*i,r=l+2.49;
    b.quad(i%2?0x98b8d6:0x90b2d1,[l,y+0.8,z],[r,y+0.8,z],[r,y+3.26,z],[l,y+3.26,z]);
  }
  b.gain = 1;
  for(let i=-6;i<=6;i++) b.box(iron,x+i*0.607,y+1.88,6.495,i%3?0.026:0.085,2.75,0.09);
  for(let i=0;i<5;i++)b.box(iron,x,y+1.02+i*0.53,6.49,7.42,0.039,0.065);
  b.box(0x416558,x,y+0.77,6.38,7.42,0.62,0.27);
}

function hardware(b: Batch,x: number,y: number,flowers: boolean) {
  b.box(iron,x,y+2.97,4.67,7.42,0.086,0.065);
  for (let j=0;j<10;j++) {
    const a=x-3.33+j*0.74,h=y+2.46+0.07*Math.cos(x+j*0.5),k=flowers?0x174234:cream;
    b.box(iron,a,h+0.31,4.67,0.04,0.46,0.045);
    b.spin(k,a,h,4.67,[[0.218,0],[0.218,0.033],[0.084,0.102],[0.067,0.18]],8);
    b.gain=7;
    b.spin(0xffefcf,a,h,4.67,[[0,-0.049],[0.208,0]],8);
    b.gain=1;
  }
  for (const s of [-1,1]) {
    const a=x+s*3.39;
    b.box(iron,a,y+1.91,5.98,0.047,2.63,0.059);
    for(let j=0;j<4;j++) {
      b.box(0xa07849,a,y+1.27+j*0.295,6.08,0.53,0.276,0.56);
      b.box(0x382314,a,y+1.34+j*0.295,5.789,0.108,0.027,0.02);
    }
  }
  if (flowers) return;
  for (let j=0;j<4;j++) {
    const a=x-3.13+j*1.68;
    b.box(iron,a,y+2.51,5.54,0.018,0.67,0.02);
    b.spin(cream,a,y+2.09,5.55,[[0.082,0],[0.083,0.278],[0.031,0.282]],8);
    b.quad(0xe1cfad,[a-0.03,y+2.21,5.478],[a+0.071,y+2.21,5.478],[a+0.084,y+1.973,5.44],[a-0.03,y+1.99,5.49]);
  }
  const u=x+2.06;
  b.box(iron,u,y+2.38,5.23,0.024,1.16,0.025);
  b.spin(0x97958c,u,y+1.57,5.23,[[0.161,0],[0.295,0.073],[0.295,0.1]],12);
  for(const s of [-1,1])b.box(iron,u+s*0.21,y+2,5.23,0.012,0.73,0.016);
  b.box(0xf3eacf,u,y+2.316,5.23,0.37,0.208,0.181);
  b.box(iron,u,y+2.316,5.13,0.294,0.127,0.013);
}

export function* stalls(hall: THREE.Group, night: THREE.IUniform) {
  const fruit = new Stock(tomato(),skin(0.29)), small = new Stock(new THREE.IcosahedronGeometry(1),skin(0.33,false));
  const long = new Stock(new THREE.CylinderGeometry(0.87,1,2,5),skin(0.46,false));
  const dahlia = new Stock(blossom(false),skin(0.6)), lily = new Stock(blossom(true),skin(0.44));
  const frames = new Batch(), cards = new Cards(frames), mat = finish(night);
  const bays: { x: number; mesh: THREE.Mesh; far: THREE.Mesh }[] = [];
  yield;
  for(let i=1;i<13;i++) {
    const x=bay(i), y=grade(x), flowers=[3,6,8,9,10,12].includes(i);
    const b=new Batch(), distant=new Batch();
    let seed=i*13000;
    const rnd=()=>hash(seed++);
    hardware(b,x,y,flowers);
    for (let j=0;j<5;j++) {
      b.gain=1.08;
      b.box(j%2?0x45261e:0x5e3827,x,y+0.088+0.154*j,4.286,7.39,0.147,0.079);
    }
    b.box(0x6e4733,x,y+0.781,4.439,7.42,0.074,0.42);
    b.box(0x211713,x,y+0.703,4.226,7.42,0.071,0.045);
    for(let j=0;j<4;j++){
      const a=x+(j-1.5)*1.83;
      b.box(iron,a,y+0.47,4.225,0.042,0.52,0.034);
      for(const h of [0.37,0.64])b.box(0xa48a57,a,y+h,4.2,0.029,0.031,0.02);
    }
    b.gain=1;
    if (flowers) window(b,x,y);
    else {
      b.box(0x503528,x,y+1.84,6.54,7.42,2.8,0.14);
      for(let j=0;j<3;j++) b.box(0x896039,x,y+1.36+j*0.54,6.31,7.39,0.061,0.43);
    }
    yield;
    for(let j=0;j<8;j++) {
      const u=x+(j-3.5)*0.892, h=grade(u);
      if (flowers) {
        const colours=[0xc63554,0xff9c0f,0xec695f,0xc27cc9,0xffdf9c,0xef89ac,0x7851b3,0xe7d9cd];
        for(let k=0;k<4;k++) {
          const a=u+(k%2-0.5)*0.426,z=4.55+Math.floor(k/2)*0.46,t=h+0.81+Math.floor(k/2)*0.179;
          const w=0.213+rnd()*0.072, high=0.392+0.263*rnd(), paper=rnd()>0.44?0xc5935c:0xf7efd9;
          b.gain = 2.24;
          b.spin(0x364943,a,t,z,[[0.131,-0.21],[0.157,0.165],[0.159,0.187]],7);
          b.spin(0x9caa96,a,t,z,[[0.165,0.165],[0.165,0.19]],7);
          b.gain = 1;
          const twist=rnd()*5,lean=(rnd()-0.5)*0.184;
          const edge=(n: number,low=false): P3=>{
            const angle=twist+n*Math.PI/4,r=low?0.073:w;
            return [a+r*Math.cos(angle)+(low?0:lean),t+(low?0.081:high+0.109*Math.sin(3*angle)),z+r*Math.sin(angle)];
          };
          for(let n=0;n<8;n++) b.quad(n%3 ? paper : tint(paper,iron,0.17),edge(n,true),edge(n+1,true),edge(n+1),edge(n));
          const colour=colours[(i*3+j+Math.floor(k/2))%8];
          for(let n=0;n<10;n++) {
            const angle=n*2.4,r=0.207*Math.sqrt(rnd()),l=a+lean+Math.cos(angle)*r,q=z+Math.sin(angle)*r,g=t+high+0.048+rnd()*0.216;
            b.tri(n%2?0x435c20:0x738535,[a,t+0.25,z],[l-0.047,g-0.085,q],[l+Math.cos(angle)*0.13,g+0.128,q+0.06]);
            if (n===0 || n===3) {
              const tip=g+0.18+rnd()*0.15;
              for(let j=0;j<6;j++) {
                const w=0.042-j*0.0044, h=tip-j*0.039;
                const k=n===0?0x7050bc:0xeeba57;
                b.tri(k,[l-w,h,q],[l+w,h,q+0.02],[l+lean*0.39,h+0.097,q-0.025]);
              }
              b.tri(0x568338,[a,t+0.32,z],[l-0.007,tip,q],[l+0.009,tip,q]);
            }
            const size=0.062+rnd()*0.061;
            (n%3===1 ? lily : dahlia).put(n%4 ? colour : colours[(j+n)%8],l,g,q,size,size,size,rnd()*1.9-0.95,0.35+rnd(),angle);
          }
          distant.spin(colour,a,t+high,z,[[0.18,-0.044],[0.16,0.125],[0.043,0.21]],5);
        }
        if(j%2===0)cards.put(['Dahlias','Lilies','Iris','Bouquets'][j/2],'$'+(10+j*2),u,h+1.91,4.88,0.33,true);
      } else {
        for(let row=0;row<4;row++) {
          const z=4.411+row*0.381, t=h+0.842+row*0.298;
          const id = (i===1 && j===7 ? [8,0,0,7][row] : (i*5+j+row*3)%12), [name,price,colour]=stock[id];
          b.box(0x38251b,u,t-0.064,z,0.882,0.155,0.382);
          b.box(id===8?0x5fa69e:0x92633c,u,t+0.004,z-0.176,0.88,0.088,0.027);
          b.box(0x805232,u+0.431,t+0.067,z,0.027,0.186,0.36);
          distant.box(tint(colour,iron,0.2),u,t+0.056,z,0.849,0.12,0.311);
          if(row===j%2*2+1)cards.put(name,price,u+0.147,t+0.342,z,0.325+0.053*rnd());
          b.box(0x503721,u,t-0.129,z+0.151,0.89,0.356,0.05);
          if (id===5 || id===6 || id===9) {
            for(let m=0;m<17;m++) {
              const a=u-0.386+m%9*0.093,h=t+0.087+Math.floor(m/9)*0.09;
              long.put(tint(colour,cream,rnd()*0.11),a,h,z,0.037+rnd()*0.009,0.186+rnd()*0.061,0.039,0.3*rnd()-0.12,1.1+rnd()*0.27);
              small.put(id===6 ? 0xa3402d:0x638127,a,h-0.074,z-0.187,0.043,0.033,0.06);
            }
          } else {
            const berry=id===7 || id===8 || id===11;
            const n=berry?14:7;
            if (berry) for(let l=0;l<4;l++) b.box(0x589387,u-0.333+l*0.221,t+0.063,z,0.213,0.101,0.32);
            for(let m=0;m<n*(berry?5:3);m++) {
              const a=u+(m%n-(n-1)*0.5)*0.83/n,z1=z+(Math.floor(m/n)-(berry?2:1))*(berry?0.058:0.111);
              const r=(berry?0.036:0.067)*(0.87+rnd()*0.24),h=t+r+Math.floor(m/n)*(berry?0.018:0.046)+(berry?0.089:0)+rnd()*0.032;
              const k=tint(colour,rnd()>0.5 ? 0xffb341 : 0x34211d,rnd()*0.24);
              (berry?small:fruit).put(k,a,h,z1,r,r*(id===2||id===4?1.38:1),r,rnd()*6,rnd()*0.6);
            }
          }
        }
      }
      if(j%4===3)yield;
    }
    const mesh=b.mesh(mat), far=distant.mesh(mat);
    mesh.name=flowers?'Flower buckets':'Highstalls'; far.name='Distant goods';
    hall.add(mesh,far);
    bays.push({x,mesh,far});
    yield;
  }
  const board=frames.mesh(mat), lettering=cards.mesh();
  hall.add(board,lettering);
  const show: ReturnType<Stock['hang']>[] = [];
  for(const [i,stock] of [fruit,small,long,dahlia,lily].entries()){
    show.push(stock.hang(hall,['Produce','Berries','Stems','Dahlias','Lilies'][i],0));
    yield;
  }
  let at = Infinity, open = false;
  const tick: Tick=(x,z)=>{
    const inside = z > -2.8 && z < 7.8 && x > -106 && x < 6;
    for(const b of bays) {
      const d = Math.abs(b.x-x);
      b.mesh.visible=inside && d<19;
      b.far.visible=inside && d>5.3 && d<38;
    }
    board.visible=lettering.visible=inside;
    const center = Math.round(x*2)/2;
    if (center === at && inside === open) return;
    at = center; open = inside;
    for(const f of show)f(center,inside?6.25:-1000);
  };
  return tick;
}
