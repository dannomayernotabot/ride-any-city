import * as THREE from 'three';
import { hash, tint } from '../../shared/geo';
import { Batch, canvas, cream, finish, iron, surface } from './batch';
import { Shape } from './shape';
import { skin, Stock } from './stock';
import { Cards } from './cards';
import type { P3 } from '../kit';

// A salmon laid on its flank, its dark back on the left, silver belly on the right.
export function salmon() {
  const b = new Shape(), rings = [[-0.52,0.013],[-0.48,0.051],[-0.405,0.091],[-0.336,0.122],[-0.309,0.115],[-0.274,0.131],[-0.1,0.147],[0.08,0.126],[0.245,0.079],[0.374,0.032],[0.41,0.026]];
  b.sweep(rings.length-1,12,0xffffff,(_,a,i) => {
    const [z,r] = rings[i];
    return [Math.cos(a)*r+z*z*0.072,r*Math.sin(a)*0.67,z];
  });
  for (let i=0; i<b.pos.length; i+=3) {
    const x=b.pos[i], z=b.pos[i+2], k = tint(0x263639,0xcad1c9,Math.min(1,Math.max(0,(x+0.119)*7.2)));
    new THREE.Color(z < -0.34 ? tint(0x294044,k,0.51) : z < -0.31 ? 0x555146 : k).toArray(b.rgb,i);
  }
  for (const s of [-1,1]) {
    b.oval(0xc3b278,0.004,s*0.053,-0.434,0.018,0.009,0.018);
    b.oval(0x090e10,0.003,s*0.06,-0.434,0.013,0.008,0.014);
    b.oval(0x42565b,0.015,s*0.086,-0.235,0.029,0.012,0.079);
  }
  const fins = new Batch();
  for (const s of [-1,1]) {
    fins.quad(0x425057,[0.02,0,0.36],[s*0.037+0.02,0,0.39],[s*0.14,0.019,0.552],[0.01,0,0.48]);
    fins.tri(0x313b40,[0.026,s*0.012,-0.486],[0.036,0,-0.52],[0.078,0,-0.426]);
  }
  fins.tri(0x35474b,[-0.123,0,-0.106],[-0.21,0.027,0.066],[-0.094,0,0.053]);
  for (let i=0;i<20;i++) {
    const x=-0.075+hash(i)*0.072, z=hash(i,1)*0.41-0.26, y=0.086-x*x*2-z*z*0.19;
    fins.tri(0x293a3c,[x,y,z],[x+0.009,y+0.004,z],[x+0.004,y,z+0.009]);
  }
  const n=b.pos.length/3;
  b.pos.push(...fins.pos); b.rgb.push(...fins.rgb); b.idx.push(...fins.index.map(i=>i+n));
  return b.geo();
}

function fillet() {
  const b = new Shape();
  // Narrow tail cut, pale belly flap and the white seams in the flesh.
  b.sweep(13,8,0xff7639,(t,a) => {
    const r = 0.148 - 0.063*t;
    return [Math.cos(a)*r,Math.sin(a)*0.037 - 0.019*t,(t-0.5)*0.36];
  });
  for (let j=0;j<14;j++) for (let i=0;i<8;i++) {
    const k=i>4 ? 0x585958 : j%3 === 1 ? 0xffb17e : i===4 ? 0xffdec2 : 0xf25d2a;
    new THREE.Color(k).toArray(b.rgb,(j*8+i)*3);
  }
  for(const end of [0,13])for(let j=1;j<7;j++)b.idx.push(end*8,end*8+j,end*8+j+1);
  return b.geo();
}

function crab() {
  const b = new Shape();
  b.oval(0xf16c29,0,0,0,0.117,0.054,0.084,10,5);
  b.oval(0xff9b4a,0,0.011,-0.041,0.09,0.027,0.055);
  for (const s of [-1,1]) {
    for (let i=0;i<4;i++) {
      const z = i*0.04-0.051;
      b.sweep(2,4,0xeb6423,(_,a,j) => {
        const r = [0.015,0.012,0.003][j];
        return [s*[0.069,0.157,0.188][j], [0,0.033,-0.034][j]+r*Math.cos(a),z*(1+j*0.52)+r*Math.sin(a)];
      });
    }
    b.oval(0xe64d15,s*0.103,0.017,-0.093,0.037,0.032,0.061,6,4);
    b.oval(0xffdfa9,s*0.088,0.03,-0.15,0.012,0.015,0.033,5,3);
    b.oval(0x371e18,s*0.045,0.033,-0.087,0.008,0.009,0.009,5,3);
  }
  return b.geo();
}

export function* seafood(hall: THREE.Group,night: THREE.IUniform) {
  const group = new THREE.Group(), b = new Batch(), tags = new Cards(b), wet = skin(0.19), white = skin(0.27,false);
  group.name = 'Fish counter'; hall.add(group);
  const fish = new Stock(salmon(),wet), dungeness = new Stock(crab(),wet);
  const slices = new Stock(fillet(),wet);
  const meat = new Stock(new THREE.SphereGeometry(1,7,4),white);
  const shell = new Stock(new THREE.IcosahedronGeometry(1),white);
  let seed = 32;
  const rnd = () => hash(++seed);
  const bed = (z: number) => 1.086 + (z-4.27)*0.37;
  for (let j=0; j<5; j++) b.box(j%2 ? 0x62321f : 0x7f4325,-3,0.35+j*0.149,4.27,7.36,0.14,0.12);
  b.box(0x879496,-3,1.056,4.265,7.38,0.112,0.15);
  b.box(0xdce4e4,-3,1.112,4.221,7.38,0.031,0.087);
  const pt = (x: number,z: number,h=0): P3 => [x,bed(z)+h,z];
  b.quad(0xc8dce1,pt(-6.67,4.27),pt(-6.67,5.59),pt(0.67,5.59),pt(0.67,4.27));
  b.box(iron,-3,1.284,5.59,7.34,0.593,0.09);
  b.box(0xd3d6cc,-3,1.6,5.59,7.37,0.06,0.1);
  b.box(0x344340,-3,2.16,6.55,7.4,2.86,0.17);
  b.box(iron,-3,2.99,4.73,7.33,0.06,0.06);
  for (let i=0;i<9;i++) {
    const x=0.31-i*0.82;
    b.box(iron,x,2.84,4.73,0.032,0.41,0.032);
    b.spin(cream,x,2.54,4.73,[[0.232,0],[0.22,0.045],[0.096,0.12],[0.073,0.2]],10);
    b.gain=8; b.spin(0xffe3ac,x,2.54,4.73,[[0,-0.057],[0.213,-0.001]],10); b.gain=1;
  }
  yield;
  // Ribbed cold room, hanging order boards and the long painted fascia.
  const g = canvas(1024,512), sign = new Batch();
  g.fillStyle='#182d30'; g.fillRect(0,0,1024,512);
  g.textAlign='center'; g.textBaseline='middle'; g.fillStyle='#ffd475'; g.font='bold 88px Georgia';
  g.fillText('PIKE PLACE FISH',512,64,940);
  g.fillStyle='#fff1d0'; g.font='italic 44px Georgia'; g.fillText('Fresh catch   •   Packed for travel',512,144,930);
  g.fillStyle='#5c231b'; g.fillRect(0,190,1024,14); g.fillStyle='#fff6ce'; g.fillRect(0,206,1024,9);
  for (let i=0;i<3;i++) {
    g.fillStyle='#242020';g.fillRect(i*342,248,340,264);
    g.fillStyle='#e8ce91';g.font='italic bold 47px Georgia';
    g.fillText(['Seasonal','Shellfish','Smoked'][i],171+i*342,283,324);
    g.fillStyle='#eee9d8';g.font='italic 32px Georgia';
    for (let j=0;j<4;j++) g.fillText(['Wild King','Halibut','Sockeye','Ling Cod','Dungeness','Razor clams','Oysters','Tiger prawns','Black Cod','Salmon','Steelhead','Salmon jerky'][i*4+j],171+i*342,343+j*44,303);
  }
  const panel = (x: number,y: number,z: number,w: number,h: number,l: number,r: number,t: number,d: number) => {
    sign.quad(0xffffff,[x+w,y-h,z],[x-w,y-h,z],[x-w,y+h,z],[x+w,y+h,z]);
    sign.uv.push(l,d,r,d,r,t,l,t);
    b.box(0x713d24,x,y,z+0.05,2*w+0.052,2*h+0.052,0.075);
  };
  panel(-3.08,2.82,6.24,1.87,0.393,0,1,1,0.574);
  for(let j=0;j<3;j++)panel(-1.34-1.66*j,2.01,6.27,0.52,0.381,j/3,(j+1)/3,0.51,0);
  for(let j=0;j<15;j++)b.box(0x57706d,0.56-j*0.5,2.24,6.438,0.051,2.6,0.04);
  for(const x of [0.42,-6.39]) {
    b.box(iron,x,1.97,5.66,0.076,2.51,0.084);
    for(let i=0;i<7;i++)b.box(i%2 ? 0xb19e7c:cream,x,1.68+i*0.089,5.87,0.57,0.081,0.54);
  }
  for(let j=0;j<37;j++) {
    const x=0.59-j*0.2;
    b.box(j%2?0xb39b80:0x584535,x,1.06,4.185,0.014,0.082,0.015);
    if(j%3===0)b.box(0x39201b,x,0.628,4.201,0.02,0.76,0.014);
  }
  const map = surface(g), mat = new THREE.MeshBasicMaterial({map, side: THREE.DoubleSide});
  mat.addEventListener('dispose',()=>map.dispose());
  group.add(sign.mesh(mat,false));
  yield;
  for (let i=0;i<590;i++) {
    const x=0.59-rnd()*7.19,z=4.32+rnd()*1.19;
    shell.put(i%3 ? 0xc0dce1 : 0xffffff,x,bed(z)+0.009,z,0.04+rnd()*0.04,0.034,0.074,rnd()*4,rnd());
  }
  const labels = [['WILD KING','$28 lb'],['DUNGENESS','$19 ea'],['SOCKEYE','$17 lb'],['OYSTERS','$15 doz'],['HALIBUT','$32 lb'],['PRAWNS','$24 lb'],['KING CRAB','$35 lb']];
  for (const [i,[title,price]] of labels.entries()) {
    const u=0.101-i*1.028;
    for (let j=0;j<13;j++) {
      const x=u-0.45+j*0.072;
      shell.put(j===4 || j===5 ? 0xffcc21 : j%2?0x395321:0x76a038,x,1.16+rnd()*0.025,4.337,0.065,0.041,0.055,rnd(),rnd());
    }
    tags.put(title,price,u+0.18,1.57+rnd()*0.12,4.89,0.395);
    for (let j=0;j<12;j++) {
      const z=4.37+j*0.094;
      shell.put(j===0 ? 0xffd332 : (j%2 ? 0x355321 : 0x629131),u+0.489,bed(z)+0.056,z,0.062,0.067,0.073,rnd(),rnd());
    }
    if (i===0 || i===4) {
      for(let j=0;j<4;j++) {
        const z=4.77+rnd()*0.14;
        fish.put(i ? 0xd4c4ad : 0xfcfcff,u-0.342+j*0.228,bed(z)+0.098,z,i?1.14:0.91,0.97,0.92+rnd()*0.2,-0.12+rnd()*0.24,-0.354,rnd()*0.36);
      }
    } else if (i===1) {
      for (let j=0;j<14;j++) {
        const z=4.474+Math.floor(j%9/3)*0.37+rnd()*0.067;
        dungeness.put(j%3 ? 0xfff6dd : 0xffcd91,u-0.319+j%3*0.303+rnd()*0.06,bed(z)+0.095+(j>=9?0.097:0),z,0.86+rnd()*0.21,1,1,rnd()*1.45-0.71,-0.35,0.23*rnd());
      }
    } else if (i===2) {
      for(let j=0;j<12;j++) {
        const x=u-0.33+(j%3)*0.32,z=4.45+Math.floor(j/3)*0.284;
        slices.put(j%2?0xfff1d6:0xfff8eb,x,bed(z)+0.086,z,0.92+rnd()*0.17,1.14,1.12,0.14+rnd()*0.22,-0.24,0.17);
      }
    } else {
      for (let j=0;j<(i===6 ? 19 : 96);j++) {
        const x=u-0.4+0.8*rnd(),z=4.39+0.99*rnd(),y=bed(z)+0.032+rnd()*0.126;
        if (i===6) {
          meat.put(0xfb5423,x,y,z,0.029,0.037,0.252,0.39,-0.32);
          meat.put(0xef6f2d,x-0.125,y-0.095,z-0.287,0.024,0.029,0.118,0.58,-0.15);
          shell.put(0xffebc2,x-0.087,y-0.079,z-0.218,0.029,0.029,0.034);
        } else shell.put(i===3 ? (j%2 ? 0x766c5c : 0xb8b39c) : (j%2 ? 0xf58e55 : 0xffb488),x,y,z,0.042,0.025,0.072,rnd()*3,-rnd());
      }
    }
    yield;
  }
  const fresh = new THREE.Group(), far = new Batch();
  group.add(fresh);
  slices.hang(fresh,'Sockeye'); fish.hang(fresh,'Salmon'); dungeness.hang(fresh,'Crabs'); meat.hang(fresh,'Fillets'); shell.hang(fresh,'Ice and shellfish');
  yield;
  // From across the street, keep the lamps, signs, prices and the coloured rows on ice.
  for (let i=0; i<37; i++) {
    const x = 0.55 - i*0.195, k=[0x667782,0xea5323,0xf09a6d,0x656355,0xb6ada0,0xec8f70,0xd85828][Math.floor(i*7/37)];
    const z=4.35+rnd()*0.14;
    far.quad(k,pt(x-0.08,z,0.06),pt(x-0.08,5.47,0.08),pt(x+0.09,5.47,0.08),pt(x+0.08,z,0.06));
    far.quad(k,pt(x-0.08,z,0),pt(x-0.08,z,0.06),pt(x+0.08,z,0.06),pt(x+0.08,z,0));
  }
  const rows=far.mesh(finish(night));
  group.add(rows);
  group.add(b.mesh(finish(night)),tags.mesh());
  return (x: number,z: number) => {
    const distance=Math.hypot(x+3,z-4.28);
    group.visible = distance < 33;
    fresh.visible = distance < 12 && z > -2.8 && x < 6;
    rows.visible = !fresh.visible;
  };
}
