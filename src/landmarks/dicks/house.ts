import * as THREE from 'three';
import { bar, box, dye, group, rect, type P3, type Parts } from '../kit';
import { as, glass, printed, solid, strip } from './parts';
import { COUNTER, FLOOR, TOP, UNDER, type Area, type Plan } from './plan';
import { bag, Batch, burger, fries, kitchen, page, shake } from './kitchen';
import { SHEET, sheet } from './sheet';
import { signs } from './signs';

const steel=0xc1c4c3, bright=0xe2e2db, grey=0x777d7c, dark=0x454747, orange=0xe07f22;
const brushed={metal:.78,rough:.27,skin:'brushed',day:.04,night:.29} as const;
const slab=({x0,x1,z0,z1}:Area,low:number,high:number,k:number,over=0) =>
  dye(box(x1-x0+2*over,high-low,z1-z0+2*over,(x0+x1)/2,(low+high)/2,(z0+z1)/2),k);

function roof(p:Plan, parts:Parts) {
  const r=p.roof, {x0,x1,z0,z1}=r, w=x1-x0, d=z1-z0, x=(x0+x1)/2, z=(z0+z1)/2;
  const tin=new Batch(), plant=new Batch(), ceiling=new Batch(), lamps=new Batch();
  parts.push(...as({rough:.95},[slab(r,TOP-.052,TOP,0xb6b5ab,-.024)]),
    // Everybody knows the place by this line, so it keeps its colour in the shade and after dark.
    ...as({skin:p.edge==='tiles'?'edge':'plain',rough:.37,day:p.edge==='tiles'?.16:.03,night:.34},[slab(r,UNDER+.033,TOP-.028,p.edge==='tiles'?0xe4701f:orange)]),
    ...as({metal:.6,rough:.28},[slab(r,UNDER+.001,UNDER+.033,0x45332c,-.016)]));
  // Leave the gravel exposed between the drip edge and the inner curb.
  for (const t of [-1,1]) {
    tin.box(bright,x,TOP-.009,z+t*(d/2-.014),w+.03,.038,.058);
    tin.box(bright,x+t*(w/2-.014),TOP-.009,z,.058,.038,d-.086);
    tin.box(grey,x,TOP+.041,z+t*(d/2-.23),w-.38,.082,.08);
    tin.box(grey,x+t*(w/2-.23),TOP+.041,z,.08,.082,d-.54);
  }
  const g=p.glass;
  function row(alongZ:boolean,axis:number,start:number,end:number) {
    const n=Math.ceil((end-start)/2.43), l=(end-start)/n;
    for (let i=0;i<n;i++) {
      const at=start+(i+.5)*l;
      const strip=(b:Batch,k:number,y:number,u:number,v:number,h:number,a:number)=>b.box(k,alongZ?u:v,y,alongZ?v:u,alongZ?a:h,.036,alongZ?h:a);
      strip(tin,0xe4e2d9,UNDER-.018,axis,at,l-.025,.09); // white enamel, as such lamps are. A dark one makes hard dots from across the street.
      for (const t of [-1,1]) {
        strip(tin,bright,UNDER-.053,axis,at+t*(l/2-.045),.046,.092);
        const a=axis+t*.024, y=UNDER-.054;
        const point=(s:number,j:number):P3=>{
          const u=a+.013*Math.cos(j*Math.PI/3), v=at+s*(l/2-.05), h=y+.013*Math.sin(j*Math.PI/3);
          return alongZ?[u,h,v]:[v,h,u];
        };
        for(let j=0;j<6;j++) lamps.quad(0xfff0cf,point(-1,j),point(1,j),point(1,j+1),point(-1,j+1));
      }
    }
  }
  if (p.boxes) {
    for (const t of [-1,1]) {
      row(true,1.5*t,z0+.47,g.z1-.45);
      row(true,2.64*t,g.z0+.63,g.z1-.45);
    }
  } else {
    row(false,(g.z0+z0)/2,x0+.6,x1-.6);
    for(let a=g.z0+.93;a<g.z1-1;a+=2.03) row(false,a,g.x0+.36,g.x1-.36);
  }
  for (const t of [-1,1]) {
    const u=x+t*w*.33;
    tin.spin(u,UNDER,z0+.38,[[.125,0,0],[.124,-.046,grey],[0,-.046,dark]],12);
    lamps.spin(u,UNDER-.047,z0+.38,[[.098,0,0],[0,-.01,0xfff0cf]],12);
  }
  const light=(x:number,z:number)=>{
    const gap=(a:number,l:number,h:number)=>Math.max(l-a,a-h,0);
    if (p.boxes) {
      const u=Math.abs(x), edge=gap(z,z0+.47,g.z1-.45), inner=gap(z,g.z0+.63,g.z1-.45);
      return 1/(1+1.8*Math.min((u-1.5)**2+edge*edge,(u-2.64)**2+inner*inner));
    }
    const lane=z-g.z0-.93, i=Math.max(0,Math.min(Math.floor((g.z1-g.z0-1.93)/2.03),Math.round(lane/2.03)));
    const front=gap(x,x0+.6,x1-.6), inside=gap(x,g.x0+.36,g.x1-.36);
    return 1/(1+1.8*Math.min(front*front+(z-(g.z0+z0)/2)**2,inside*inside+(lane-i*2.03)**2));
  };
  for (let a=x0;a<x1-.001;a+=1.2) for(let b=z0;b<z1-.001;b+=1.2) {
    const u=Math.min(x1,a+1.2), v=Math.min(z1,b+1.2);
    ceiling.quad(0xf3eadb,[a,UNDER,b],[u,UNDER,b],[u,UNDER,v],[a,UNDER,v]);
  }
  for (let a=x0+1.2;a<x1-.001;a+=1.2) tin.box(0x837f76,a,UNDER,z,.009,.006,d);
  for (let a=z0+1.2;a<z1-.001;a+=1.2) tin.box(0x989287,x,UNDER+.001,a,w,.005,.008);
  parts.push(...ceiling.finish({day:.1,night:.85,rough:.33},(x,_,z)=>(.35+.5*light(x,z))/.85),...lamps.finish({day:1.2,night:5}));

  // Mushroom extractors and the bent intake at the grill end of the building.
  const back=z1-1.38, mx=(g.x0+g.x1)/2;
  for(const u of [mx-1.5,mx,mx+1.5]) {
    tin.box(grey,u,TOP+.092,back,.78,.184,.78);
    tin.spin(u,TOP,back,[[.28,.18,0],[.29,.44,steel],[.36,.47,dark],[.43,.56,steel],[.46,.77,bright],[.4,.85,steel],[.19,.9,bright],[0,.9,grey]],16);
  }
  const a=mx-1.49,b=back-2.08;
  tin.box(steel,a,TOP+.34,b,1.1,.68,1.24);
  tin.quad(grey,[a-.55,TOP+.68,b-.62],[a+.55,TOP+.68,b-.62],[a+.55,TOP+.4,b-1.17],[a-.55,TOP+.4,b-1.17]);
  for(const t of [-1,1]) tin.tri(steel,[a+t*.55,TOP+.68,b-.62],[a+t*.55,TOP+.4,b-1.17],[a+t*.55,TOP+.18,b-.62]);
  plant.quad(dark,[a-.55,TOP+.18,b-.62],[a-.55,TOP+.4,b-1.17],[a+.55,TOP+.4,b-1.17],[a+.55,TOP+.18,b-.62]);
  for (const u of p.pole?.striped?[mx+2.12,mx-3.93]:[mx+1.62]) {
    const v=back-2.8;
    tin.box(dark,u,TOP+.085,v,1.61,.17,1.35);
    plant.box(0x8c8376,u,TOP+.66,v,1.87,.99,1.52);
    plant.box(dark,u,TOP+.67,v-.764,1.54,.77,.019);
    for(let i=0;i<9;i++) tin.box(grey,u,TOP+.34+i*.084,v-.79,1.56,.041,.048);
    tin.spin(u,TOP+1.155,v,[[.57,0,0],[.57,.09,steel],[.5,.09,bright],[.5,.015,grey],[0,.015,dark]],20);
    for(let j=-3;j<=3;j++) tin.box(grey,u+j*.126,TOP+1.22,v,.022,.024,2*Math.sqrt(.25-(j*.126)**2));
    for(const t of [-1,1]) {
      tin.box(steel,u+t*.38,TOP+.16,back-1.54,.064,.064,1.29);
      tin.spin(u+t*.38,TOP,back-.91,[[.035,0,0],[.035,.19,steel],[0,.19,grey]],7);
    }
  }
  if(p.boxes) {
    for(let v=z1-6;v<z1-.6;v+=1.29) tin.box(steel,x1-.7,TOP+.53,v,.045,1.06,.045);
    for(const h of [.54,1.06]) tin.box(steel,x1-.7,TOP+h,z1-3.4,.048,.045,5.3);
  }
  parts.push(...tin.finish({metal:.62,rough:.33}),...plant.finish({rough:.61}));
  return light;
}

/** Height of the bar over the sliding windows. */ const BAR=1.46;
function windows(p:Plan,parts:Parts,print:Parts,panes:Parts) {
  const {x0,x1,z0,z1}=p.glass, w=x1-x0,d=z1-z0,x=(x0+x1)/2,z=(z0+z1)/2;
  const tile=new Batch(), tin=new Batch(), glass=new Batch(), c=COUNTER, h=c-.05;
  const k=p.wall==='plain'?0xb7a387:0xb39b90;
  tile.box(k,x,(h-1.2)/2,z0+.087,w,h+1.2,.174);
  tin.box(steel,x,c-.025,z0-.036,w+.16,.05,.518);
  parts.push(...as(brushed,[dye(bar([x0-.08,c-.025,z0-.295],[x1+.08,c-.025,z0-.295],.025,.025,12),bright)]));
  tin.box(grey,x,c-.064,z0-.259,w+.12,.028,.025);
  if (p.wall==='plain') tin.box(0x786956,x,.51,z0,w,.009,.007);
  for(const y of [c+.025,UNDER-.035]) tin.box(bright,x,y,z0,w,.058,.083);
  for(const t of [-1,1]) {
    const a=x+t*w/2;
    tile.box(k,a-t*.087,(h-1.2)/2,z+.087,.174,h+1.2,d-.174);
    if (p.wall==='plain') tin.box(0x786956,a,.51,z,.007,.009,d);
    tin.box(steel,a-t*.07,c-.025,z+.111,.3,.05,d-.222);
    for(const y of [c+.025,UNDER-.035]) tin.box(bright,a,y,z,.083,.058,d);
    for(let i=0;i<=p.sides;i++) {
      const b=z0+d*i/p.sides, s=i===0?.12:.06;
      tin.box(steel,a,(c+UNDER)/2,b,s,UNDER-c,s);
      if (i<p.sides) {
        const e=z0+d*(i+1)/p.sides;
        glass.quad(0xcee5df,[a,c,b],[a,c,e],[a,UNDER,e],[a,UNDER,b]);
      }
    }
  }
  let left=x0;
  for(const [i,width] of p.bays.entries()) {
    const right=left+width, mid=(left+right)/2, open=p.open.some(a=>Math.abs(a-mid)<.01);
    if(i) tin.box(steel,left,(c+UNDER)/2,z0,.06,UNDER-c,.072);
    // Low and slim, or it would cross the face of whoever takes the order.
    tin.box(bright,mid,BAR,z0,width,.034,.05);
    glass.quad(0xdaecec,[right,BAR,z0],[left,BAR,z0],[left,UNDER,z0],[right,UNDER,z0]);
    for(const t of [-1,1]) {
      const u=mid+(open?-1:t)*width/4, v=z0+t*.018;
      const l=u-width/4+.015,r=u+width/4-.015;
      glass.quad(0xc9e5e3,[r,c+.045,v],[l,c+.045,v],[l,BAR-.01,v],[r,BAR-.01,v]);
      for (const a of [l,r]) tin.box(steel,a,(c+BAR)/2+.012,v,.024,BAR-c-.05,.024);
      for (const y of [1.062,BAR-.03]) tin.box(steel,u,y,v,width/2-.042,.024,.026);
      tin.box(grey,r-.042,1.24,v-.012,.018,.136,.036);
    }
    if(open) {
      tin.box(bright,mid+.34,c+.009,z0-.152,.63,.018,.31);
      for(const t of [-1,1]) tin.box(steel,mid+.34+t*.31,c+.025,z0-.15,.011,.025,.31);
    } else {
      tin.box(0xf3ecdb,mid+.18,c+.166,z0-.081,.316,.15,.012);
      tin.box(grey,mid+.18,c+.054,z0-.085,.02,.109,.02);
      print.push(...as({day:.25,night:.85},[page(mid+.18,c+.166,z0-.089,.316,.15,SHEET.next)]));
    }
    if(i===0) {
      const tilt=(g:THREE.BufferGeometry)=>g.rotateZ(-.13).translate(mid-.32,1.85,z0+.016);
      parts.push(...as({},[tilt(dye(box(.46,.26,.018),0xcf4829))]));
      print.push(...as({day:.28,night:.83},[tilt(page(0,0,-.011,.46,.26,SHEET.shakes))]));
    }
    left=right;
  }
  parts.push(...tile.finish({skin:p.wall,night:.15}),...tin.finish(brushed)); panes.push(glass.geometry());
}

function rear(p:Plan, parts:Parts) {
  const fittings=new Batch(), light=new Batch(), paint=new Batch();
  const wing=p.rear[p.boxes?1:0];
  for (const r of p.rear) {
    const {x0,x1,z0,z1,eave,high}=r;
    parts.push(...as({skin:'plaster'},[slab(r,-1.2,high,r.colour)]));
    if(eave) {
      parts.push(...as({rough:.76},[slab(r,high,high+.19,0x8a7562,eave),slab(r,high+.19,high+.225,0xb3a796,eave+.022)]));
      for(const x of [x0+.26,x1-.26]) {
        fittings.spin(x,-.6,z1+.058,[[.063,0,0],[.063,high+.6,grey]],8);
        for(const h of [.33,1.95]) fittings.box(dark,x,h,z1+.056,.144,.047,.14);
      }
    }
    if (high>5) for(const t of [-1,1]) for(const v of [z0+1.45,z0+4,z0+6.55]) {
      const a=t===1?x1:x0;
      fittings.box(dark,a,4.48,v,.132,1.16,1.51);
      light.box(0x675e4e,a+t*.07,4.48,v,.014,1.01,1.39);
      fittings.box(steel,a+t*.085,4.48,v,.028,1.042,.043);
      fittings.box(steel,a+t*.074,3.91,v,.18,.073,1.6);
    }
    if(x0 < -15) for(const x of [x0+2.75,x0+7.64]) {
      paint.box(0x66594a,x,1,z0,4.12,2.82,.15);
      // Five rows of panels, the upper one with panes, each with a pressed frame. Seen from Holman Road it was one blank sheet before.
      for(let i=0;i<5;i++) {
        const y=-.115+i*.55;
        for(let j=0;j<4;j++) {
          const u=x+(j-1.5)*.965;
          if(i<4) { fittings.box(0xd3cbb8,u,y,z0-.085,.955,.54,.03); fittings.box(0xbdb49f,u,y,z0-.105,.8,.385,.014); fittings.box(0xd9d2c1,u,y,z0-.114,.72,.305,.01); }
          else { fittings.box(0xd3cbb8,u,y+.225,z0-.085,.955,.09,.03); fittings.box(0xd3cbb8,u,y-.225,z0-.085,.955,.09,.03); for(const t of [-1,1]) fittings.box(0xd3cbb8,u+t*.42,y,z0-.085,.115,.37,.03); fittings.box(0x262c30,u,y,z0-.08,.74,.37,.01); fittings.box(0xd3cbb8,u,y,z0-.09,.03,.37,.016); }
        }
        if(i) fittings.box(dark,x,y-.275,z0-.082,3.86,.014,.03);
      }
      fittings.box(steel,x,.3,z0-.125,.3,.035,.04); fittings.box(grey,x,-.395,z0-.09,3.88,.03,.05);
      // A hooded lamp over each door and two yellow posts beside it.
      fittings.box(0x6b6459,x,2.5,z0-.12,.46,.05,.26); light.box(0xffe0a8,x,2.468,z0-.13,.36,.014,.17);
      for(const t of [-1,1]) for(const [a,b,k] of [[-.8,.62,0xd8a51f],[.62,.74,0x2f2d2a],[.74,.92,0xd8a51f]]) paint.spin(x+t*2.24,0,z0-.55,[[.065,a,0],[.065,b,k],[0,b,k]],10);
    }
    // Bread crates and flat boxes wait by the wall between the doors.
    if(x0 < -15) {
      const v=z0-.36, u=x0+5.2;
      for(let i=-3;i<4;i++) { paint.box(i%2?0x2f5f9a:0xd9702a,u,.085+i*.17,v,.66,.15,.5); paint.box(0x2b2723,u,.165+i*.17,v,.6,.02,.44); }
    }
  }
  function door(x:number,z:number,turn:number,service=false) {
    const b=new Batch(), lamp=new Batch(), step=new Batch();
    // The lot drops nearly half a metre below the rear sill at Broadway. Split the rise there.
    const drop=p.boxes ? .22 : 0;
    step.box(0xb5afa3,0,-(.65+drop)/2,-.45,1.2,.65-drop,.9);
    if(drop) step.box(0xb5afa3,0,-.115,-.25,1.19,.23,.5);
    b.box(dark,0,1.0925,0,1.13,2.185,.14);
    b.box(service?grey:0xe8892b,0,1.0575,-.077,1,2.115,.028);
    b.box(steel,0,.194,-.094,.94,.374,.014);
    b.box(dark,0,1.61,-.096,.187,.207,.018);
    b.box(steel,.4,1,-.114,.046,.212,.051); b.box(bright,.342,1.03,-.145,.165,.025,.036);
    b.box(0x6b6459,0,2.5,-.105,.415,.105,.24); lamp.box(0xffe5b6,0,2.414,-.117,.35,.085,.2);
    for(const g of [...step.finish({skin:'plaster'}),...b.finish({rough:.43,metal:.23}),...lamp.finish({day:.23,night:3.5})]) parts.push(g.rotateY(turn).translate(x,0,z));
  }
  for(const {x,z,face} of p.doors??[]) door(x,z,face==='front'?0:face==='left'?Math.PI/2:-Math.PI/2);
  door(wing.x1-1.65,wing.z1,Math.PI,true);
  const a=wing.x1-3.23, b=wing.z1+.2;
  fittings.box(grey,a,.68,b,.42,.37,.29);
  fittings.box(dark,a,.71,b+.15,.29,.1,.024);
  for(const t of [-1,1]) {
    fittings.spin(a+t*.36,-.65,b,[[.034,0,0],[.034,1.71,grey],[0,1.71,dark]],8);
    fittings.box(steel,a+t*.24,.98,b,.29,.064,.067); fittings.box(steel,a+t*.119,.9,b,.061,.21,.063);
  }
  parts.push(...fittings.finish({metal:.43}),...light.finish({night:1.23}),...paint.finish({rough:.63}));
}

// The polisher leaves small circular changes in the way the sheet catches light.
let sleeve: THREE.BufferGeometry;
function pillar(x:number,z:number) {
  if (!sleeve) {
    const b=new Batch();
    for (const t of [-1,1]) for(const side of [true,false]) {
      const pt=(u:number,y:number):P3=>side ? [t*.14,y,-t*u] : [t*u,y,t*.14];
      for (let i=0;i<4;i++) for (let j=-1;j<30;j++) {
        const a=-.14+i*.07, l=j<0 ? -1.2 : UNDER*j/30, h=UNDER*(j+1)/30;
        b.quad(0xaaa599,pt(a,l),pt(a+.07,l),pt(a+.07,h),pt(a,h));
      }
    }
    [sleeve]=b.finish({...brushed,rough:.46});
    const {position:p,normal:n}=sleeve.attributes;
    for(let i=0;i<p.count;i++) {
      const dx=n.getX(i), dz=n.getZ(i), u=p.getX(i)*dz-p.getZ(i)*dx;
      const v=.055*Math.sin(p.getY(i)*21+u*8);
      n.setXYZ(i,dx+dz*v,-u*.4,dz-dx*v);
    }
    sleeve.normalizeNormals();
  }
  return sleeve.clone().translate(x,0,z);
}

interface Foot { x:number; z:number; start:number; end:number; height:number }
function outside(p:Plan, parts:Parts) {
  const feet:Foot[]=[], g=p.glass, tin=new Batch();
  if(p.pillars) {
    for(const [x,z] of p.pillars) {
      parts.push(pillar(x,z));
      for(const t of [-1,1]) tin.box(steel,x+t*.139,UNDER/2,z-.138,.012,UNDER,.013);
    }
    const a=p.pillars[0][1], b=p.pillars[1][1];
    const [x,z]=p.pillars[1];
    // The paving is a few centimetres uphill from the kitchen here.
    parts.push(...as({skin:'plaster'},[dye(box(.5,.3,.5,x,.06,z),0xb5aa95)]));
    tin.box(steel,0,.897,(a+b)/2,.42,.046,b-a-.27);
    for (const t of [-1,1]) tin.box(grey,t*.198,.855,(a+b)/2,.023,.044,b-a-.28);
    parts.push(...tin.finish({...brushed,rough:.46}),...burger(0,.92,a+.43),...fries(-.07,.92,a+.61),...shake(.08,.92,a+.64),...bag(.01,.92,b-.4));
  }
  let start=parts.reduce((sum,g)=>sum+g.attributes.position.count,0);
  function foot(x:number,z:number,g:THREE.BufferGeometry) {
    const end=start+g.attributes.position.count;
    feet.push({x,z,start,end,height:0}); parts.push(g); start=end;
  }
  const white=p.wall==='mosaic';
  for (const t of [-1,1]) {
    const side=t===1?g.x1:g.x0, length=g.z1-g.z0;
    // At Wallingford leave the rear step on the left and the long front kerb on the right clear.
    const spacing=length>7 && !p.boxes ? length/4 : length/3;
    for(const offset of length>7 ? [-1,0,1] : length>6 ? [0,t] : [0]) {
      const x=side+t*1.2, z=(g.z0+g.z1)/2+offset*spacing;
      foot(x,z,(wheelStop??=stop()).clone().translate(x,0,z));
    }
    for (const blue of p.boxes?[false]:[false,true]) {
      const x=side+t*.39, z=g.z0+(p.boxes?3.1:1.62)+(blue ? .61 : 0);
      const bin=new Batch(), k=blue?0x24548a:white?0xe9e6dc:0x211f21, lid=blue?0x193c68:white?0xd3283a:0x19181a;
      // Face the opening and the sticker out towards the parked cars.
      const block=(c:number,u:number,y:number,v:number,w:number,h:number,d:number)=>bin.box(c,x+t*u,y,z+v,d,h,w);
      block(k,0,.391,0,.53,.882,.52);
      block(lid,0,.841,0,.57,.052,.566);
      block(lid,-.085,.992,0,.52,.26,.35);
      block(0x080809,.093,.984,0,.44,.183,.012);
      for(const j of [-1,1]) block(lid,.17,.99,j*.239,.042,.252,.16);
      block(lid,.17,1.095,0,.44,.046,.16);
      block(0xece6d7,.262,.455,0,.22,.33,.008);
      block(0x40735e,.267,.577,0,.206,.069,.006);
      foot(x,z,bin.finish({rough:.65,night:.085})[0]);
    }
  }
  return feet;
}

let wheelStop:THREE.BufferGeometry;
function stop() {
  const b=new Batch(), foot=rect(.24,1.8), cap=rect(.12,1.64);
  const at=([u,v]:number[],y:number):P3=>[u,y,v];
  for(let i=0;i<4;i++) {
    const j=(i+1)%4, a=at(foot[i],.055), d=at(foot[j],.055);
    b.quad(0xaca99e,at(foot[i],-.05),a,d,at(foot[j],-.05));
    b.quad(i%2?0xcecabd:0xbcb9b1,a,at(cap[i],.13),at(cap[j],.13),d);
  }
  // Leave a square around each drilled hole and fill up to the rim.
  const top=0xc6c3b9;
  for(const [l,r] of [[-.82,-.74],[-.62,.62],[.74,.82]]) {
    const [p,q,r1,s]=rect(.12,r-l,0,(l+r)/2);
    b.quad(top,at(p,.13),at(s,.13),at(r1,.13),at(q,.13));
  }
  for(const v of [-.68,.68]) {
    const point=(i:number,square:boolean):P3=>{
      const u=Math.cos(i*Math.PI/4), w=Math.sin(i*Math.PI/4), r=square ? .06/Math.max(Math.abs(u),Math.abs(w)) : .019;
      return [r*u,.13,v+r*w];
    };
    for(let i=0;i<8;i++) b.quad(top,point(i,true),point(i,false),point(i+1,false),point(i+1,true));
    b.spin(0,.13,v,[[.019,0,0],[.015,-.024,0x534f48],[0,-.024,0x252220]],8);
  }
  return b.finish({rough:.88,night:.085})[0];
}

export function lay(o:THREE.Object3D, ground:(x:number,z:number)=>number) {
  const a=(o.getObjectByName('strip') as THREE.Mesh | undefined)?.geometry;
  if(a) {
    const p=a.attributes.position;
    for(let i=0;i<p.count;i++) p.setY(i,ground(p.getX(i),p.getZ(i))+.008); // the slab lies .006 over what the ground says
    p.needsUpdate=true; a.computeVertexNormals(); a.computeBoundingBox(); a.computeBoundingSphere();
  }
  const m=o.getObjectByName('house') as THREE.Mesh, g=m.geometry, v=g.attributes.position as THREE.BufferAttribute;
  let moved=false;
  for(const f of m.userData.feet as Foot[]) {
    const h=ground(f.x,f.z)-FLOOR;
    if (h===f.height) continue;
    for(let i=f.start;i<f.end;i++) v.setY(i,v.getY(i)+h-f.height);
    v.addUpdateRange(f.start*3,(f.end-f.start)*3);
    f.height=h; moved=true;
  }
  if(moved) { v.needsUpdate=true; g.computeBoundingBox(); g.computeBoundingSphere(); }
}

export function house(p:Plan) {
  const parts:Parts=[], print:Parts=[], panes:Parts=[];
  const light=roof(p,parts);
  windows(p,parts,print,panes); rear(p,parts); kitchen(p,parts,print,light);
  const turns=signs(p,parts,print), feet=outside(p,parts), m=solid(parts);
  m.name='house'; m.userData.feet=feet;
  const o=group(m,printed(print,sheet),glass(panes));
  if(turns) o.add(turns);
  for(const child of o.children) child.position.y=FLOOR;
  if(p.boxes) o.add(strip());
  return o;
}
