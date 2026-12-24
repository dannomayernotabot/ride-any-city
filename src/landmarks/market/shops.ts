import * as THREE from 'three';
import { hash, tint } from '../../shared/geo';
import { bay, grade, width } from '../pikeplace';
import { Batch, canvas, cream, finish, iron, surface, teal, type Tick } from './batch';
import { Cards } from './cards';
import { skin, Stock } from './stock';

// Plain lettering. Names from the open map, with descriptions for the unnamed counters.
const stores = [
  ['Three Girls Bakery','Fresh bread','Rolls','Pastries'],
  ['CHEESE','Aged cheddar','Gouda','Curds'],
  ['Saffron Spice','Chilli','Cinnamon','Pepper'],
  ['PRESERVES','Orchard jam','Honey','Jellies'],
  ['Aditi Chai','Loose leaf','Spiced tea','Tea tins'],
  ['Chukar Cherries','Dried fruit','Cherries','Chocolate'],
  ["Lowell’s",'Breakfast','Coffee','Lunch'],
  ['GLASS','Blown glass','Beads','Ornaments'],
  ['The Jewelry Box','Silver','Stones','Pendants'],
  ['Lands of Origin','Coffee','Cocoa','Spices'],
  ['Cinnamon Works','Cookies','Cakes','Buns'],
  ['CRAFTS','Pottery','Vases','Bowls'],
];
const colours=[0x6a2826,0x1d4236,0x73512f,0x232425,0x682f29,0x284746];
const goods=[0xbd783b,0xffbf50,0xc4491d,0x93271f,0x535b38,0x6d1923,0xeee9d6,0x359a9e,0xc28d44,0x89381d,0xc99052,0x477569];

export function* shops(hall: THREE.Group, night: THREE.IUniform) {
  const mat=finish(night), b=new Batch(), sign=new Batch(), g=canvas(1024,2048);
  const labels=new Cards(b,16), trays: {x: number; mesh: THREE.Mesh}[]=[];
  const loaves = new Stock(new THREE.SphereGeometry(1,7,4),skin(0.66,false));
  const glass=new Batch();
  for(const [j,[name,left,middle,right]] of stores.entries()) {
    const i=j+1, x=bay(i), y=grade(x), w=width(i), k=colours[j%colours.length], c=goods[j], d=new Batch(), bakery=j===0||j===10;
    const diner=j===6, craft=j===7||j===8||j===11;
    g.save();g.translate(512,j*160+80);
    g.fillStyle='#191714';g.fillRect(-512,-80,1024,160);
    g.fillStyle='#d9ac68'; g.fillRect(-504,-73,1008,3);g.fillRect(-504,70,1008,3);
    g.textAlign='center';g.textBaseline='middle';
    g.font=j%3===0?'bold 102px Georgia':'bold 101px Arial';
    g.fillStyle=diner?'#ff5843':'#ffe6bb';g.fillText(name,0,4,966);
    g.restore();
    const u=Math.min(w/2-0.23,Math.max(1.15,name.length*0.15));
    const l=x-u,r=x+u,t=y+2.944,h=t-0.57;
    sign.quad(cream,[l,h,0.609],[r,h,0.609],[r,t,0.609],[l,t,0.609]);
    const v=1-j*160/2048;
    sign.uv.push(0,v-160/2048,1,v-160/2048,1,v,0,v);
    b.box(k,x,y+2.77,-0.5,w,0.91,2.16);
    b.box(0x261b18,x,y+0.379,0.024,w,0.74,1.19);
    b.box(k,x,y+0.411,0.48,w,0.64,0.3);
    b.box(0x453427,x,y+0.74,0.016,w,0.088,1.26);
    for(const s of [-1,1]) b.box(k,x+s*(w/2-0.064),y+1.18,-0.47,0.127,2.32,2.18);
    for(const f of [0.83,1.23,1.63,2.03]) {
      b.box(0x86583b,x,y+f,-1.02,w,0.063,0.56);
      b.gain=3.4;
      b.box(0xffda9e,x,y+f-0.05,-0.785,w-0.31,0.022,0.03);
      b.gain=1;
    }
    const n=Math.floor(w/0.24);
    for(let a=0;a<n;a++) {
      const p=x-w/2+0.2+a*(w-0.4)/(n-1), q=hash(a,i);
      for(let row=0;row<3;row++) {
        const f=y+0.89+0.4*row,height=0.178+0.124*hash(i,a,row), tone=tint(c,q>0.48?0xf9dd88:0x231407,hash(a>>2,row,i)*0.62);
        d.gain=1.36;
        d.box(tone,p,f+height/2,-0.91,0.158,height,0.183);
        if(q<0.81)d.box(a%4 ? cream:0xc29663,p,f+height*0.45,-0.813,0.131,0.065,0.014);
        d.box(q>0.35?0x996a37:iron,p,f+height,-0.91,0.164,0.032,0.197);
      }
      for(let row=0;row<2;row++) {
        const f=y+0.848+row*0.227, z=0.38-row*0.36, tone=tint(c,q<0.5?0xf1c681:0x290d09,hash(i,row,a)*0.36);
        if (j===1) {
          // Waxed halves and cheddar wedges, cut face towards the glass.
          d.spin(a%3 ? 0xd58022:0xf0cc74,p,f,z,[[0.113,-0.074],[0.113,0.108],[0,0.108]],8);
          if((a+row)%2) d.box(0xffdd98,p,f+0.033,z+0.087,0.128,0.128,0.068);
          if(a%3===1)d.spin(0xefdda6,p,f+0.137,z,[[0.088,-0.029],[0.088,0.071],[0,0.071]],7);
        } else if (craft || bakery) {
          loaves.put(craft?colours[(a+row)%6]:tone,p,f,z,0.11,bakery?0.094:0.168,0.153,q*0.9);
          if(craft) {
            d.box(iron,p,y+2.05,0.12,0.009,0.667,0.009);
            loaves.put([0xe4372b,0x4c9ba7,0xefa834,0x59b25a][a%4],p,y+1.66,0.12,0.089,0.122,0.089);
          }
        } else {
          d.spin(tone,p,f,z,[[0.077,-0.073],[0.08,0.089],[0.054,0.139]],6);
          d.spin(0xe0c989,p,f,z,[[0.062,0.137],[0.062,0.158],[0,0.158]],6);
          d.box(cream,p,f+0.028,z+0.075,0.089,0.068,0.018);
        }
      }
    }
    yield;
    b.box(iron,x,y+1.343,0.173,w,0.034,0.861);
    glass.quad(0xffffff,[x-w/2,y+0.79,0.571],[x+w/2,y+0.79,0.571],[x+w/2,y+1.342,0.571],[x-w/2,y+1.342,0.571]);
    for(let a=-1;a<=1;a++) {
      const p=x+a*w*0.31;
      b.box(iron,p-0.56,y+1.065,0.579,0.028,0.56,0.028);
      labels.put([left,middle,right][a+1],'',p,y+1.38,0.531,0.39,diner,1);
      b.box(iron,p,y+2.254,0.095,0.027,0.51,0.027);
      b.spin(teal,p,y+2.019,0.095,[[0.216,0],[0.092,0.11],[0.051,0.19]],8);
      b.gain=7;b.spin(0xffdc87,p,y+2.019,0.095,[[0,-0.078],[0.18,0]],8);b.gain=1;
      if (diner) {
        d.spin(iron,p,y,-0.36,[[0.14,0],[0.042,0.08],[0.042,0.65]],9);
        d.spin(0xc73422,p,y,-0.36,[[0.188,0.62],[0.213,0.73],[0,0.77]],10);
      }
    }
    const mesh=d.mesh(mat);
    mesh.name='Shop goods'; hall.add(mesh); trays.push({x,mesh});
    yield;
  }
  const map=surface(g), lettering=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide});
  lettering.addEventListener('dispose',()=>map.dispose());
  const group=new THREE.Group();
  group.name='Shopfronts';
  group.add(sign.mesh(lettering,false),labels.mesh(),b.mesh(mat),glass.mesh(new THREE.MeshBasicMaterial({color:0x83b6c5,transparent:true,opacity:0.12,depthWrite:false}),false));
  hall.add(group);
  const show=loaves.hang(group,'Baking and glass',0);
  const tick: Tick=(x,z)=>{
    group.visible=z>-2.8 && z<7.8 && x>-106 && x<6;
    for(const t of trays)t.mesh.visible=group.visible&&Math.abs(x-t.x)<12;
    if(group.visible)show(Math.round(x),11);
  };
  return tick;
}
