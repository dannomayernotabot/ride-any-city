import * as THREE from 'three';
import { join, type P2, type P3, type Parts } from '../kit';
import { as, card, type Finish } from './parts';
import { COUNTER, UNDER, type Plan } from './plan';
import { SHEET, type Cell } from './sheet';

// A single buffer per finish, even for the little things on the trays.
type Ring = [radius:number,height:number,colour:number];
const colours = new Map<number,THREE.Color>();
const circles = new Map<number,P2[]>();
export class Batch {
  private pos=new Float32Array(576);
  private rgb=new Float32Array(576);
  private normals=new Float32Array(576);
  private used=0;
  tri(k: number, a: P3, b: P3, c: P3, na?:P3, nb?:P3, nc?:P3) {
    const i=this.used;
    if (i===this.pos.length) {
      const p=new Float32Array(i*2), q=new Float32Array(i*2);
      p.set(this.pos); q.set(this.rgb); this.pos=p; this.rgb=q;
      const n=new Float32Array(i*2); n.set(this.normals); this.normals=n;
    }
    const p=this.pos, q=this.rgb;
    p[i]=a[0]; p[i+1]=a[1]; p[i+2]=a[2]; p[i+3]=b[0]; p[i+4]=b[1]; p[i+5]=b[2]; p[i+6]=c[0]; p[i+7]=c[1]; p[i+8]=c[2];
    let rgb=colours.get(k);
    if (!rgb) { rgb=new THREE.Color(k); colours.set(k,rgb); }
    q[i]=q[i+3]=q[i+6]=rgb.r; q[i+1]=q[i+4]=q[i+7]=rgb.g; q[i+2]=q[i+5]=q[i+8]=rgb.b;
    const n=this.normals;
    if (na && nb && nc) { n.set(na,i); n.set(nb,i+3); n.set(nc,i+6); }
    else {
      const u=b[0]-a[0], v=b[1]-a[1], w=b[2]-a[2], l=c[0]-a[0], m=c[1]-a[1], h=c[2]-a[2];
      const x=v*h-w*m, y=w*l-u*h, z=u*m-v*l, s=1/(Math.sqrt(x*x+y*y+z*z)||1);
      n[i]=n[i+3]=n[i+6]=x*s; n[i+1]=n[i+4]=n[i+7]=y*s; n[i+2]=n[i+5]=n[i+8]=z*s;
    }
    this.used+=9;
  }
  quad(k: number, a: P3, b: P3, c: P3, d: P3) {
    this.tri(k,a,b,c); this.tri(k,a,c,d);
  }
  box(k: number,x: number,y: number,z: number,w: number,h: number,d: number) {
    const l=x-w/2, r=x+w/2, b=y-h/2, t=y+h/2, a=z-d/2, f=z+d/2;
    this.quad(k,[l,b,f],[r,b,f],[r,t,f],[l,t,f]);
    this.quad(k,[r,b,a],[l,b,a],[l,t,a],[r,t,a]);
    this.quad(k,[l,b,a],[l,b,f],[l,t,f],[l,t,a]);
    this.quad(k,[r,b,f],[r,b,a],[r,t,a],[r,t,f]);
    this.quad(k,[l,t,f],[r,t,f],[r,t,a],[l,t,a]);
    this.quad(k,[l,b,a],[r,b,a],[r,b,f],[l,b,f]);
  }
  // Each ring gives the radius, height and colour of the strip down to the last ring.
  spin(x:number,y:number,z:number,rings:Ring[], n=10, wrinkle=0) {
    let circle=circles.get(n);
    if (!circle) {
      circle=Array.from({length:n},(_,i):P2=>[Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]);
      circles.set(n,circle);
    }
    const rows=rings.map(([r,h],j)=>circle.map(([u,v],i):P3=>{
      const d=r && wrinkle ? r+wrinkle*Math.sin(i*8.31+j*2.1) : r;
      return [x+d*u,y+h,z+d*v];
    }));
    // Average the two profile normals only across bends of 35 degrees or less.
    const slopes=rings.slice(1).map(([r,h],j):P2=>{
      const a=h-rings[j][1], b=rings[j][0]-r, l=Math.hypot(a,b);
      return [a/l,b/l];
    });
    for (const [j,[a,b]] of slopes.entries()) {
      const normals=(row:number,other?:P2)=>{
        let u=a,v=b;
        if (!rings[row][0]) { u=0; v=Math.sign(b); }
        else if (other && a*other[0]+b*other[1]>=Math.cos(35*Math.PI/180)) {
          u+=other[0]; v+=other[1]; const l=Math.hypot(u,v); u/=l; v/=l;
        }
        return circle.map(([c,s]):P3=>[u*c,v,u*s]);
      };
      const lo=normals(j,slopes[j-1]), hi=normals(j+1,slopes[j+1]), p=rows[j], q=rows[j+1], k=rings[j+1][2];
      for (let i=0;i<n;i++) {
        const t=(i+1)%n;
        if (rings[j+1][0]) this.tri(k,p[i],q[i],q[t],lo[i],hi[i],hi[t]);
        if (rings[j][0]) this.tri(k,p[i],q[t],p[t],lo[i],hi[t],lo[t]);
      }
    }
    return rows;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(this.pos.subarray(0,this.used),3));
    g.setAttribute('color',new THREE.BufferAttribute(this.rgb.subarray(0,this.used),3));
    g.setAttribute('normal',new THREE.BufferAttribute(this.normals.subarray(0,this.used),3));
    return g;
  }
  finish(f: Finish, at?: (x:number,y:number,z:number)=>number) { return this.used ? as(f,[this.geometry()],at) : []; }
}

const paper = 0xfff7e6, orange = 0xeb6623, steel = 0x979e9e, dark = 0x333738;
const lit={day:.5,night:1.1}, stainless={day:.26,night:.7,rough:.28,metal:.62,skin:'brushed'} as const;
type Light = (x:number,y:number,z:number)=>number;
// Translate and light in one pass. join() reads the unchanged attributes in place.
function copy(g: THREE.BufferGeometry,x:number,y:number,z:number,s=1,at?:Light) {
  const o=new THREE.BufferGeometry(), a=g.attributes.position.array, p=new Float32Array(a.length);
  Object.assign(o.attributes,g.attributes);
  if (at) {
    const [day,night,rough,metal]=g.attributes.stuff.array, stuff=new Float32Array(a.length/3*4);
    for(let i=0,j=0;i<a.length;i+=3,j+=4) {
      const u=x+s*a[i], v=z+s*a[i+2], h=y+s*a[i+1], k=at(u,h,v);
      p[i]=u; p[i+1]=h; p[i+2]=v;
      stuff[j]=day*k; stuff[j+1]=night*k; stuff[j+2]=rough; stuff[j+3]=metal;
    }
    o.setAttribute('stuff',new THREE.BufferAttribute(stuff,4));
  } else for(let i=0;i<a.length;i+=3) { p[i]=x+s*a[i]; p[i+1]=y+s*a[i+1]; p[i+2]=z+s*a[i+2]; }
  return o.setAttribute('position',new THREE.BufferAttribute(p,3));
}
function serving(make:(b:Batch)=>void) {
  let shape:THREE.BufferGeometry;
  return (x:number,y:number,z:number,s=1):Parts=>{
    if (!shape) { const b=new Batch(); make(b); [shape]=b.finish({day:.2,night:.5,rough:.7}); } // paper throws the light of the tubes back, but it is no lamp
    return [copy(shape,x,y,z,s)];
  };
}
export const burger=serving(b=>{
  // The paper lies flat under the bun. Only the four tips curl away from the tray.
  const sheet:P3[]=[];
  for (const t of [-1,1]) sheet.push([-.095*t,0,-.051*t],[-.095*t,t<0?.009:.015,-.095*t],[-.046*t,0,-.095*t],
    [.046*t,0,-.095*t],[.095*t,t<0?.018:.008,-.095*t],[.095*t,0,-.051*t]);
  for (let i=0;i<12;i+=3) {
    b.tri(paper,sheet[i],sheet[i+1],sheet[i+2]);
    for (const j of [i,i+2]) b.tri(0xfffdf1,[0,.0005,0],sheet[j],sheet[(j+(j===i?2:1))%12]);
  }
  b.spin(0,0,0,[[.053,.0001,0],[.061,.006,0xb7682a],[.06,.021,0xe6a450]],20);
  b.spin(0,0,0,[[.058,.020,0],[.064,.024,0x4b2013],[.064,.039,0x602710],[0,.041,0x673115]],20,.0016);
  // A slice goes soft where its corners pass the edge of the meat.
  const cheese=(i:number,edge:boolean):P3=>{
    const a=i*Math.PI/10+.14,u=Math.cos(a),v=Math.sin(a),r=.056/Math.pow(u**8+v**8,1/8);
    const d=edge?r:Math.min(.062,r-.005);
    return [d*u,edge?.041-Math.max(0,r-.064)*.96:.039,d*v];
  };
  for(let i=0;i<20;i++) {
    const a=cheese(i,false),c=cheese(i+1,false);
    b.quad(0xffb115,a,c,cheese(i+1,true),cheese(i,true));
  }
  const leaf=(i:number,outer:boolean):P3=>{
    const a=i*Math.PI/14,d=outer?.065+.003*Math.sin(7*a):.05;
    return [d*Math.cos(a),outer?.044+.0035*Math.sin(11*a)+.001*Math.cos(7*a):.043,d*Math.sin(a)];
  };
  for(let i=0;i<28;i++) {
    const a=leaf(i,false),c=leaf(i+1,false);
    b.tri(0x729227,[0,.041,0],c,a); b.quad(i%3?0x91b735:0xb2cb47,a,c,leaf(i+1,true),leaf(i,true));
  }
  const dome=b.spin(0,0,0,[[.058,.041,0],[.061,.05,0xffcd7c],[.058,.061,0xf3a23d],[.046,.073,0xdf842c],[.024,.080,0xc86a22],[0,.082,0xbd5d1b]],20,.00095);
  // Use the actual triangle under each seed, including the small wrinkles in the crust.
  for(let i=0;i<14;i++) {
    const j=2+i%3,k=i*7%20, a=dome[j][k], c=dome[j][(k+1)%20], d=dome[j+1][(k+1)%20];
    const point=(u:number,v:number,h=0):P3=>[a[0]+u*(c[0]-a[0])+v*(d[0]-a[0]),a[1]+v*(d[1]-a[1])+h,a[2]+u*(c[2]-a[2])+v*(d[2]-a[2])];
    const rim:P3[]=[], width=Math.hypot(c[0]-a[0],c[2]-a[2]), depth=Math.hypot(d[0]-a[0],d[2]-a[2]);
    for(let m=0;m<6;m++) {
      const t=m*Math.PI/3, u=.0021*Math.cos(t), v=.001*Math.sin(t), r=i*2.4;
      rim.push(point(.34+(u*Math.cos(r)-v*Math.sin(r))/width,.31+(v*Math.cos(r)+u*Math.sin(r))/depth));
    }
    for(let m=0;m<6;m++) b.tri(0xffdfa1,point(.34,.31,.0013),rim[m],rim[(m+1)%6]);
  }
});
export const fries=serving(b=>{
  const sleeve=(h:number):[P3,P3,P3,P3]=>{
    const u=.037+h*.16,v=.017+h*.09;
    return [[-u,h,-v],[u,h,-v],[u,h,v],[-u,h,v]];
  };
  const rows=[0,.045,.057,.071].map(sleeve);
  for(let j=1;j<4;j++) for(let i=0;i<4;i++) {
    const k=(i+1)%4;
    b.quad(j===2?orange:paper,rows[j-1][i],rows[j][i],rows[j][k],rows[j-1][k]);
  }
  b.quad(0xc17a24,...sleeve(.036));
  for(let i=0;i<16;i++) {
    const x=i%6-(i<12?2.5:1.5),z=Math.floor(i/6)-1;
    const dx=x*.117+.046*Math.sin(i*3), dz=z*.16+.03*Math.cos(i*4);
    const h=(.07+.02*Math.sin(i*7.7))/Math.hypot(1,dx,dz);
    const stick=(t:number):P3[]=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      [x*.013+dx*t+.0035*u,.036+t,z*.012+dz*t+.0035*v]);
    const a=stick(0),d=stick(h),gold=[0xffcd52,0xffdf82,0xee9c28,0xffbb32][i%4];
    for(let j=0;j<4;j++) {
      const k=(j+1)%4;
      b.quad(gold,a[j],d[j],d[k],a[k]);
    }
    b.quad(i%3?0xd47b25:0xae561b,d[0],d[3],d[2],d[1]);
  }
});
export const shake=serving(b=>{
  b.spin(0,0,0,[[.032,0,0],[.037,.062,paper],[.0379,.073,orange],[.0384,.079,paper],[.039,.086,orange],
    [.044,.142,paper],[.047,.144,paper],[.049,.148,orange],[.044,.156,0xff8f44],[.04,.152,orange],[0,.152,0xf8772c]],18);
  const straw=(i:number,h:number,x:number):P3=>[x+.0036*Math.cos(i*2*Math.PI/5),h,.0036*Math.sin(i*2*Math.PI/5)];
  for(let i=0;i<5;i++) {
    const a=straw(i,.221,.007),c=straw(i+1,.221,.007),d=straw(i,.258,.026),e=straw(i+1,.258,.026);
    b.quad(paper,straw(i,.152,.007),a,c,straw(i+1,.152,.007));
    b.quad(paper,a,d,e,c);
    if (i>0 && i<4) b.tri(0x893825,d,straw(0,.258,.026),e);
  }
});
export const bag=serving(b=>{
  // Pinch the gussets in as the mouth closes, then fold the lip forwards.
  const rows=[ [0,.072,.043,.003,0],[.036,.075,.045,.009,0],[.16,.074,.047,.015,.002],
    [.207,.075,.024,.022,.003],[.251,.075,.003,.004,-.003],[.232,.076,.002,.003,-.021] ];
  const rings=rows.map(([h,w,d,f,z],j):P3[]=>{
    const k=j===2?.003:-.001;
    return [[-w,h,z-d],[.021,j===1?.058:h,z-d+k],[w,h,z-d],[w-f,h,z],[w,h,z+d],[-.034,j===2?.18:h,z+d-k],[-w,h,z+d],[f-w,h,z]];
  });
  for(let j=1;j<rings.length;j++) for(let i=0;i<8;i++) {
    const a=rings[j-1],c=rings[j],k=(i+1)%8;
    b.quad(j===5?0xfffceb:i%4<2?paper:0xe5d8c0,a[i],c[i],c[k],a[k]);
  }
  const lip=rings[5];
  b.quad(0xc8bba5,lip[7],lip[0],lip[1],lip[3]); b.tri(0xc8bba5,lip[1],lip[2],lip[3]);
  b.quad(0xc8bba5,lip[3],lip[4],lip[5],lip[7]); b.tri(0xc8bba5,lip[5],lip[6],lip[7]);
});

// Right on the page is -x for somebody looking in through the front.
export function page(x:number,y:number,z:number,w:number,h:number,cell:Cell) {
  return card([x+w/2,y-h/2,z],[x-w/2,y-h/2,z],[x-w/2,y+h/2,z],[x+w/2,y+h/2,z],cell);
}

// Cut both the case and its print on the same rounded outline.
function board(b: Batch, print: Parts, cell: Cell, x:number,y:number,z:number,w:number,h:number,r:number,k:number) {
  const [u,v,du,dv]=cell, n=w===h ? 10 : 3, rows:P2[]=[];
  for (const t of [-1,1]) for (let i=0;i<=n;i++) {
    if (t===1 && !i && h===2*r) continue;
    const a=(t<0 ? n-i : i)*Math.PI/(2*n+1);
    rows.push([w/2-r+r*Math.cos(a),t*(h/2-r+r*Math.sin(a))]);
  }
  for (let i=1;i<rows.length;i++) {
    const [a,l]=rows[i-1], [c,m]=rows[i];
    const q=card([x+a,y+l,z],[x-a,y+l,z],[x-c,y+m,z],[x+c,y+m,z],cell);
    for (let j=0;j<6;j++) {
      const p=q.attributes.position;
      q.attributes.uv.setXY(j,u+du*(.5+(x-p.getX(j))/w),1-v-dv*(.5+(y-p.getY(j))/h));
    }
    print.push(q);
    b.quad(k,[x-a,y+l,z+.06],[x+a,y+l,z+.06],[x+c,y+m,z+.06],[x-c,y+m,z+.06]);
    for (const t of [-1,1]) b.quad(k,[x+t*a,y+l,z],[x+t*c,y+m,z],[x+t*c,y+m,z+.06],[x+t*a,y+l,z+.06]);
  }
  for (const [a,l] of [rows[0],rows[rows.length-1]]) b.quad(k,[x-a,y+l,z],[x+a,y+l,z],[x+a,y+l,z+.06],[x-a,y+l,z+.06]);
}

// The same appliances in all four kitchens. Shape them once, then bake in
// the light at their actual position under the tubes of this shop.
function fixture(make:(b:{food:Batch; tin:Batch; black:Batch; hot:Batch; menus:Parts})=>void) {
  let stock:Parts, pictures:Parts;
  return (parts:Parts, print:Parts, x:number,z:number, at:Light)=>{
    if (!stock) {
      const food=new Batch(), tin=new Batch(), black=new Batch(), hot=new Batch(), menus:Parts=[];
      make({food,tin,black,hot,menus});
      stock=[...food.finish(lit),...tin.finish(stainless),...black.finish({day:.22,night:.6,rough:.43,metal:.25}),...hot.finish({day:.9,night:3.3})];
      pictures=menus.length ? as({day:.54,night:1.36},[join(menus)]) : [];
    }
    for(const g of stock) parts.push(copy(g,x,0,z,1,at));
    for(const g of pictures) print.push(copy(g,x,0,z));
  };
}
const clock=fixture(({tin,menus})=>{
  board(tin,menus,SHEET.clock,1.55,2.35,-.123,.48,.48,.24,dark);
  tin.box(0x63412a,-1.75,2.35,-.085,1.04,.65,.065);
  menus.push(page(-1.75,2.35,-.119,.96,.57,SHEET.picture));
});
const boards=fixture(({tin,menus})=>{
  SHEET.menu.forEach((c,i)=>{
    const x=(1-i)*1.33;
    board(tin,menus,c,x,2.4,.32,1.25,.6,.062,0x765539);
    for (const t of [-1,1]) tin.box(dark,x+t*.44,2.79,.35,.019,.22,.018);
  });
});
// Nested cups. Each lip rolls back to meet the one above it.
function cups(food:Batch,x:number,y:number,z:number,h:number,n:number) {
  const stack:Ring[]=[[.043,0,0],[.052,h-.016*n,paper]];
  for(let j=n-1;j>=0;j--) stack.push([.056,h-.016*j-.009,orange],[.052,h-.016*j,paper]);
  stack.push([0,h,0xcbb395]);
  food.spin(x,y,z,stack,16);
}
const till=fixture(({food,tin,black,hot})=>{
  const u=-.51, v=.4;
  black.box(dark,u,1.06,v,.34,.12,.27); tin.box(0x737677,u,1.21,v,.24,.19,.1);
  black.box(0x28383b,u,1.22,v-.055,.21,.124,.016);
  hot.box(0x8af4bd,u-.04,1.23,v-.065,.085,.012,.005);
  cups(food,.21,1,v,.28,5);
  food.box(paper,-.23,1.028,v+.12,.15,.056,.135);
  tin.box(steel,-.23,1.064,v+.12,.06,.017,.14);
  food.box(orange,-.23,1.06,v-.055,.079,.12,.076);
  for (let j=0;j<6;j++) food.box(j%2?paper:0xce3d2a,-.26+j*.012,1.162,v-.054+.017*Math.sin(j),.007,.11+.03*Math.sin(j*5),.007);
  // Paper cups with a rolled rim. The ketchup stands a little below it.
  for (const a of [-.04,.045]) food.spin(a,1,v,[[.025,0,0],[.0325,.03,paper],[.0345,.033,paper],[.033,.0355,0xfffcf2],[.031,.033,0xe9dcc6],[.0295,.027,0xe9dcc6],[.012,.0285,0xb5200f],[0,.029,0xc42a14]],16);
});
// At Broadway leave a full aisle at both ends of the pass.
const pass=(n:number)=>fixture(({food,tin,hot})=>{
  const width=.35*n;
  tin.box(0x797e7c,0,.51,0,width,.92,.63);
  for (const t of [-1,1]) tin.box(steel,t*(width/2-.04),1.22,0,.064,.62,.62);
  tin.box(steel,0,1.53,0,width,.12,.64);
  for (let j=0;j<n;j++) {
    const a=.35*(j+.5-n/2);
    tin.box(0x929595,a,1,0,.336,.06,.67);
    if (j) tin.box(steel,a-.175,1.08,0,.014,.17,.66);
    if (j%4!==1) for (let i=0;i<3;i++) {
      food.box(i===1?0xffcf76:paper,a,1.076,-.21+i*.19,.154,.092,.143);
      food.box(j%2?orange:0xa53023,a,1.079,-.282+i*.19,.025,.08,.003);
    }
    if (j%3===1) hot.spin(a,1.47,0,[[.147,0,0],[.07,-.095,0xff932e],[0,-.095,0xffbf56]],8);
  }
});
const shortPass=pass(8), longPass=pass(12);
const grill=fixture(({food,tin,hot,black})=>{
  tin.box(steel,0,.48,0,2.8,.86,.82);
  black.box(0x3d3937,0,.936,0,2.65,.055,.8);
  for(let i=0;i<9;i++) {
    const x=-1.08+i*.27;
    black.box(dark,x,.81,-.43,.08,.08,.045);
    tin.box(steel,x,.825,-.455,.01,.035,.009);
    for(let j=0;j<(i%3)+1;j++) food.spin(x,.9635,-.25+j*.22,[[.079,0,0],[.076,.022,0x542713],[0,.022,j===0?0x86452a:0x603018]],8);
  }
  tin.box(steel,0,1.94,0,2.78,.24,1.03);
  for (const t of [-1,1]) {
    const a=t*1.39, c=t*1.06;
    tin.quad(steel,[a,2.06,-.515],[a,2.06,.515],[c,UNDER,.46],[c,UNDER,-.14]);
    hot.box(0xffdfa1,t*.67,1.808,-.39,1.17,.028,.055);
  }
  tin.quad(0x888e8c,[-1.39,2.06,-.515],[1.39,2.06,-.515],[1.06,UNDER,-.14],[-1.06,UNDER,-.14]);
  black.box(dark,0,1.94,-.516,2.58,.145,.006);
  for(let i=-12;i<=12;i++) tin.box(steel,i*.1,1.94,-.522,.016,.141,.011);
});

// Measured from the centre of a .70 m worktop. The mixers face -x, the cold line faces +x.
const mixers=fixture(({tin,black,food})=>{
  for(const z of [-.185,0,.185]) {
    black.box(dark,-.065,.922,z,.32,.044,.165);
    tin.box(steel,.043,1.106,z,.059,.326,.099);
    tin.spin(-.09,.944,z,[[.046,0,0],[.068,.186,steel],[.071,.195,0xcacec7],[0,.195,0x694532]],10);
    tin.spin(-.09,1.139,z,[[.009,0,0],[.009,.073,steel]],6);
    black.box(0x474b49,-.054,1.24,z,.27,.088,.142);
    tin.spin(-.113,1.202,z,[[.074,0,0],[.078,.08,steel],[.06,.1,0xbbc1bf],[0,.1,steel]],10);
    black.box(dark,.084,1.24,z,.012,.046,.088);
    food.box(orange,.091,1.25,z,.004,.019,.033);
  }
  for(let i=0;i<4;i++) {
    const z=-.18+i*.12;
    food.spin(.145,.9,z,[[.047,0,0],[.047,.184,[0x9d3125,0xf4cd8b,0x643728,0xb84b27][i]],[.022,.209,0xc89b6a],[.022,.222,dark],[0,.222,dark]],8);
    tin.box(steel,.145,1.15,z,.012,.062,.012); black.box(dark,.112,1.182,z,.09,.017,.023);
  }
  for (const z of [-.367,.36]) cups(food,-.06,.9,z,.37,4);
});
const fryers=fixture(({tin,black,food})=>{
  for(const z of [-.24,.24]) {
    black.box(0x434847,-.076,.98,z,.53,.16,.46);
    black.box(dark,.169,1.125,z,.041,.45,.454);
    tin.box(steel,.17,1.339,z,.053,.019,.462);
    // Vent slots and the folded hem on the back are visible from the lot.
    for(let i=0;i<5;i++) black.box(0x25292a,.191,1.18+i*.025,z,.005,.011,.285);
    tin.box(steel,.19,1.073,z,.015,.031,.44);
    const h=z>0?1.135:1.036;
    tin.box(steel,-.089,1.061,z,.46,.023,.419);
    food.box(0x875215,-.085,1.074,z,.413,.007,.38);
    for(const t of [-1,1]) {
      const a=z+t*.144;
      tin.box(steel,-.08,h+.11,a,.37,.012,.012);
      tin.box(steel,-.08+t*.18,h+.11,z,.012,.013,.29);
      const x=-.08+t*.18;
      for(let i=-4;i<=4;i++) {
        const u=-.08+i*.044;
        tin.quad(steel,[u-.003,h,a],[u+.003,h,a],[u+.003,h+.11,a],[u-.003,h+.11,a]);
      }
      for(let i=-3;i<=3;i++) {
        const v=z+i*.047;
        tin.quad(steel,[x,h,v-.003],[x,h,v+.003],[x,h+.11,v+.003],[x,h+.11,v-.003]);
      }
      for(let i=0;i<2;i++) {
        tin.box(steel,x,h+.027+i*.044,z,.006,.005,.291);
        tin.box(steel,-.08,h+.028+i*.044,a,.364,.005,.006);
      }
    }
    tin.box(steel,-.08,h,z,.366,.009,.29);
    black.box(dark,-.294,h+.113,z,.109,.033,.043);
    if(z>0) {
      for(const t of [-1,1]) tin.box(steel,.124,1.215,t*.106+z,.071,.018,.017);
      for(let i=0;i<28;i++) {
        const height=.106+.026*Math.cos(i);
        food.box(i%2?0xf5a62c:0xffcf57,-.22+.047*(i%7),h+.004+height/2,z-.09+.059*Math.floor(i/7),.023,height,.04);
      }
    }
  }
});
const warmer=fixture(({tin,food,hot})=>{
  tin.box(steel,-.073,.947,0,.5,.094,.66);
  for(const s of [-1,1]) {
    tin.box(steel,.151,1.159,s*.294,.043,.357,.038);
    tin.box(steel,-.073,1.041,s*.315,.5,.106,.03);
    hot.spin(-.072,1.292,s*.144,[[.074,0,0],[.109,-.049,0xff7728],[0,-.049,0xffb63a]],9);
  }
  for(let i=0;i<24;i++) {
    const height=.06+.034*Math.sin(i*3.5);
    food.box(i%3?0xffb12b:0xffd766,-.197+.054*(i%6),.993+height/2,.115*Math.floor(i/6)-.17,.034,height,.097);
  }
  for(const y of [1.257,1.29]) tin.quad(steel,[-.31,y,-.335],[-.31,y,.335],[.18,y+.052,.335],[.18,y+.052,-.335]);
  for(const s of [-1,1]) {
    const x=s<0?-.31:.18,h=s<0?1.257:1.309,z=s*.335;
    tin.box(steel,x,h+.015,0,.009,.036,.67);
    tin.quad(steel,[-.31,1.257,z],[-.31,1.29,z],[.18,1.342,z],[.18,1.309,z]);
  }
});
const rack=fixture(({tin,black,food})=>{
  for(const t of [-1,1]) for(const s of [-1,1]) {
    const x=-.07+t*.245,z=s*.323;
    const wheel=(i:number,t:number):P3=>[x+t*.018,.09+.04*Math.cos(i*Math.PI/4),z+.04*Math.sin(i*Math.PI/4)];
    for(let i=0;i<8;i++) {
      black.quad(dark,wheel(i,-1),wheel(i,1),wheel(i+1,1),wheel(i+1,-1));
      for(const u of [-1,1]) black.tri(0x474b49,[x+u*.018,.09,z],wheel(i,u),wheel(i+1,u));
    }
    tin.box(steel,x,.96,z,.024,1.68,.024);
  }
  for(let i=0;i<9;i++) {
    const y=.18+i*.181;
    tin.box(0x707778,-.07,y,0,.509,.026,.641);
    for(let j=0;j<(i<5?2:6);j++) food.spin(-.07+(j%2?.141:-.141),y+.013,.205*(Math.floor(j/2)-1),
      [[.072,0,0],[.078,.044,0xedab54],[.056,.07,0xd78432],[0,.077,0xbd6825]],6);
  }
});
const cooler=fixture(({tin,black})=>{
  black.box(dark,0,.122,0,.39,.144,.88);
  tin.box(0x697e74,.011,1.039,0,.443,1.722,.965);
  for(const t of [-1,1]) {
    tin.box(0x8c9e92,.25,1.045,t*.24,.042,1.66,.465);
    for(const y of [.41,1.54]) {
      tin.box(steel,.276,y,t*.454,.021,.09,.024);
      tin.box(steel,-.215,y,t*.426,.014,.117,.033);
    }
    for(const y of [.83,1.29]) black.box(dark,.297,y,t*.062,.06,.026,.03);
    tin.box(steel,.326,1.06,t*.062,.032,.49,.03);
  }
  black.box(0x404544,-.214,1.686,0,.01,.28,.836);
  for(let i=0;i<8;i++) tin.box(0x66716b,-.222,1.573+i*.032,0,.008,.014,.77);
  tin.box(steel,-.215,1.355,0,.014,.125,.19);
  black.box(dark,-.224,1.368,0,.005,.043,.126);
});
const prep=fixture(({tin,food})=>{
  tin.box(0x606764,.041,.958,0,.455,.116,.964);
  for(let i=0;i<4;i++) {
    const z=(i-1.5)*.235,k=[0xdf4020,0x87a335,0x537534,0xe5d7bf][i];
    for(const t of [-1,1]) {
      tin.box(steel,.036+t*.211,1.045,z,.019,.069,.222);
      tin.box(steel,.036,1.045,z+t*.103,.41,.068,.016);
    }
    food.box(k,.036,1.035,z,.399,.042,.186);
    for(let j=0;j<6;j++) food.spin(-.091+.12*(j%3),1.056,z+(j<3?-.042:.042),[[.039,0,0],[.04,.011+.005*Math.sin(j*4),k],[0,.019,k]],6);
  }
});
const chute=fixture(({tin,food})=>{
  const y=(x:number)=>1.124-.32*x;
  for(const z of [-.247,0,.247]) {
    const a=-.184,c=.302;
    tin.quad(steel,[a,y(a),z],[c,y(c),z],[c,y(c)+.044,z],[a,y(a)+.044,z]);
    for(const x of [-.16,.24]) tin.box(steel,x,(y(x)+.9)/2,z,.026,y(x)-.89,.018);
  }
  tin.quad(steel,[-.184,y(-.184),-.247],[-.184,y(-.184),.247],[.302,y(.302),.247],[.302,y(.302),-.247]);
  tin.box(steel,.3,1.047,0,.012,.048,.5);
  for(let i=0;i<5;i++) {
    const x=.214-.155*(i%3),z=i<3?-.122:.122;
    const wrap=(j:number,r:number,h:number):P3=>{
      const a=j*Math.PI/4,u=x+r*Math.cos(a);
      return [u,y(u)+h,z+r*Math.sin(a)];
    };
    for(let j=0;j<8;j++) {
      const a=wrap(j,.072,0),c=wrap(j+1,.072,0),d=wrap(j,.068,.061),e=wrap(j+1,.068,.061);
      food.quad(j%3?paper:orange,a,d,e,c); food.tri(j%2?orange:0xf7d8a6,d,wrap(j,0,.074),e);
    }
  }
});
const drinks=fixture(({tin,black,food})=>{
  // Coffee urn and six soda valves on a common drain board.
  tin.spin(.04,.9,-.349,[[.107,0,0],[.107,.05,dark],[.119,.062,steel],[.119,.366,steel],[.125,.38,dark],[.048,.413,steel],[0,.413,dark]],12);
  black.box(dark,.04,1.324,-.349,.05,.029,.055);
  black.box(dark,.18,1.047,-.349,.075,.038,.04);
  tin.box(steel,.21,1.027,-.349,.016,.047,.017);
  black.box(dark,.032,.928,.123,.51,.056,.675);
  black.box(0x454b49,-.085,1.123,.123,.181,.425,.66);
  tin.box(steel,.07,1.275,.123,.386,.117,.644);
  for(let i=0;i<6;i++) {
    const z=-.142+i*.106;
    black.spin(.196,1.168,z,[[.012,0,0],[.026,.032,dark],[.026,.053,dark]],7);
    black.box(dark,.16,1.138,z,.014,.16,.033);
    food.box([0xb63822,0x362722,0xe59026,0x6e8b40,0x38658a,0xab3322][i],.265,1.28,z,.006,.074,.091);
    tin.box(steel,.151,.962,z,.24,.014,.073);
    tin.box(steel,-.178,1.208,z,.01,.129,.018);
  }
});
const sleeves=fixture(({tin,food})=>{
  tin.box(steel,0,2.07,0,.234,.036,1.17);
  for(const s of [-1,1]) for(const t of [-1,1]) tin.box(steel,s*.108,2.48,t*.554,.014,UNDER-2.06,.014);
  for(let i=0;i<8;i++) {
    const z=(i-3.5)*.127;
    const h=i%3?.141:.109;
    food.spin(0,2.088,z,[[.047,0,0],[.054,h-.033,paper],[.056,h-.024,i%3?0xe3dac6:orange],[.057,h,paper],[0,h,0xd0bfa7]],8);
  }
});
const sill=fixture(({tin,food,black})=>{
  for(let i=0;i<2;i++) food.spin(0,1,-.309+i*.104,[[.042,0,0],[.042,.162,i?0xe9ad20:0xc63816],[.029,.18,paper],[.006,.227,orange],[0,.227,orange]],14);
  food.spin(0,1,-.062,[[.065,0,0],[.065,.203,paper],[.02,.203,paper],[.02,.174,0x906b46],[0,.174,dark]],10);
  black.box(0x66422b,0,1.009,.19,.151,.018,.235);
  food.box(paper,0,1.02,.19,.134,.004,.207);
  tin.box(steel,0,1.026,.1,.074,.009,.034);
  for(let i=0;i<4;i++) black.box(dark,0,1.023,.142+i*.023,.085,.002,.004);
});

// The people and the equipment use the same centres. Leave room on the floor at the back for the fridge and rolling rack.
export function stations({glass:{x0,x1,z0,z1}}:Plan) {
  const front=z0+1.55, end=z1-1.15, length=end-front, deep=length>4, small=length<3;
  return {front,end,deep,small,right:x1-.43,left:x0+.43,
    mix:front+(deep?.86:.46), fry:front+(deep?length*.44:1.43), cold:end-.5, salad:front+(deep?1.03:.51)};
}

export function kitchen(plan: Plan, parts: Parts, print: Parts, light: (x:number,z:number)=>number) {
  const {x0,x1,z0,z1}=plan.glass, w=x1-x0, mid=(x0+x1)/2, z=z1-.54;
  const tin=new Batch(), food=new Batch(), tiles=new Batch(), floor=new Batch();
  const {front,end,deep,small,right,left,mix,fry,cold,salad}=stations(plan);
  const shelf=front+(deep?1.82:.66);
  const at = (x:number,y:number,z:number) => {
    const side=Math.min(x-x0,x1-x), edge=Math.min(side,z1-z,z-z0);
    const below=y<.89 && (side<.8 || z<z0+.75 || (z>z1-.96 && Math.abs(x-mid)<1.4) ||
      (Math.abs(z-z0-1.99)<.33 && Math.abs(x-mid)<(w<8?1.4:2.1)));
    const shade=side<.92 && y<2.05 && Math.abs(z-shelf)<.64;
    return (.58+.42*Math.min(1,Math.max(0,edge)*1.6))*(.27+.73*Math.min(1,y))*(.65+.48*light(x,z))*(below?.48:shade?.69:1);
  };
  for (let x=x0;x<x1-.001;x+=1) {
    const a=Math.min(x1,x+1);
    for (let f=z0;f<z1-.001;f+=1) {
      const t=Math.min(z1,f+1);
      floor.quad(0xb26447,[x,.05,f],[x,.05,t],[a,.05,t],[a,.05,f]);
    }
    tiles.box(0xbab8a6,(x+a)/2,.95,z1-.03,a-x,1.8,.06);
    food.box(0xe8892b,(x+a)/2,(UNDER+1.85)/2,z1-.03,a-x,UNDER-1.85,.06);
  }
  clock(parts,print,mid,z1,at); boards(parts,print,mid,z0,at);
  // Cash drawers, cup dispensers, condiment pots and a row of folded orders.
  tin.box(steel,mid,.506,z0+.46,w-.32,.912,.56);
  tin.box(0xa1a49f,mid,.982,z0+.4865,w-.46,.036,.527);
  for (const x of plan.windows) {
    till(parts,print,x,z0,at);
    const v=z0+.4;
    parts.push(...bag(x+.44,COUNTER,v),...bag(x+.61,COUNTER,v+.075,.93),...bag(x+.45,COUNTER,v+.16,1.05));
  }
  (w<8?shortPass:longPass)(parts,print,mid,z0+1.99,at);
  grill(parts,print,mid,z,at);
  for(const t of [-1,1]) {
    const x=t<0?left:right, back=t<0?cold-.491:small?end:end-.68;
    tin.box(steel,x,.877,(front+back)/2,.7,.046,back-front);
    tin.box(0x626966,x-t*.05,.457,(front+back)/2,.541,.814,back-front-.026);
    sleeves(parts,print,x-t*.245,shelf,at);
    sill(parts,print,x+t*.31,front+(deep?(t<0?2.53:1.5):.56),at);
  }
  mixers(parts,print,right,mix,at);
  fryers(parts,print,right,fry,at);
  prep(parts,print,left,salad,at);
  cooler(parts,print,left,cold,at);
  if(deep) {
    const sink=end-1.35;
    tin.box(steel,right-.056,.92,sink,.51,.042,.674);
    tin.box(0x474c4c,right-.056,.942,sink,.427,.008,.59);
    tin.box(steel,right+.166,1.109,sink,.038,.344,.039);
    tin.box(steel,right+.036,1.266,sink,.269,.038,.041);
    tin.box(steel,right-.084,1.241,sink,.042,.056,.038);
    for(const s of [-1,1]) tin.spin(right+.156,.941,sink+s*.115,[[.032,0,0],[.032,.06,steel],[0,.06,s<0?0xb24a36:0x374e69]],8);
  }
  if(!small) {
    warmer(parts,print,right,fry+(deep?1.15:.84),at);
    rack(parts,print,right,end-.34,at);
    chute(parts,print,left,salad+(deep?1.28:.79),at);
    drinks(parts,print,left,cold-(deep?1.51:1.006),at);
  }
  parts.push(...floor.finish({...lit,skin:'floor'},at),...tiles.finish({...lit,skin:'edge'},at),...food.finish(lit,at),
    ...tin.finish(stainless,at));
  plan.open.forEach((x,i)=>{
    const a=x+.34, tray=COUNTER+.018;
    parts.push(...burger(a,tray,z0-.17),...fries(a+.172,tray,z0-.18),...shake(a-.158,tray,z0-.17));
    if (!i) parts.push(...bag(a+.43,COUNTER,z0-.18));
  });
}
