import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, Facade, flood, group, join, lights, made, plate, prism, rect, rod, shine, type P2, type Parts } from '../../../src/landmarks/kit';

const stone = 0xd6cbb8, pale = 0xf1e4c7, shade = 0x928576, iron = 0x292e35, green = 0x286464;
const gold = 0xbb894a, red = 0xa91e13, cream = 0xffe6ac, steel = 0x6a6860;
const block = box(1, 1, 1).toNonIndexed(), pane = new THREE.PlaneGeometry().rotateY(Math.PI).toNonIndexed();
const bulb = new THREE.IcosahedronGeometry(0.5);
const tint = [0x465764,0x566875,0x415766,0x607685];

// Stamp one wall at a time. Zero depth marks a flat face, negative a round lamp.
class Batch {
  parts: Parts = [];
  rows: number[][] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, colour: number) {
    this.rows.push([x, y, z, w, h, d, colour]);
  }
  finish(x = 0, z = 0, turn = 0) {
    if (!this.rows.length) return;
    const stamp = (d: number) => d < 0 ? bulb : d ? block : pane;
    const n = this.rows.reduce((sum, r) => sum + stamp(r[5]).attributes.position.array.length, 0);
    const pos = new Float32Array(n), nor = new Float32Array(n), rgb = new Float32Array(n);
    const g = new THREE.BufferGeometry(), c = new THREE.Color();
    let i = 0;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    for (const [u, y, v, w, h, d, colour] of this.rows) {
      const a = stamp(d).attributes, p = a.position.array;
      const normal = a.normal.array;
      c.setHex(colour);
      for (let j = 0; j < p.length; j += 3, i += 3) {
        const px = u + w*p[j], pz = v + Math.abs(d)*p[j+2];
        pos[i] = x + px*cos + pz*sin; pos[i+1] = y + h*p[j+1]; pos[i+2] = z + pz*cos - px*sin;
        nor[i] = normal[j]*cos + normal[j+2]*sin; nor[i+1] = normal[j+1]; nor[i+2] = normal[j+2]*cos - normal[j]*sin;
        c.toArray(rgb, i);
      }
    }
    for (const [key, a] of Object.entries({ position: pos, normal: nor, color: rgb })) g.setAttribute(key, new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    this.rows.length = 0;
  }
}

// Plain channel letters. Make one set and turn the faces towards each approach.
function alphabet() {
  const path = (p: P2[]) => new THREE.Shape(p.map(([x,y]) => new THREE.Vector2(x,y)));
  const oval = (a: number, b: number) => path([[-a,-b+.1],[-a+.13,-b],[a-.13,-b],[a,-b+.1],[a,b-.1],[a-.13,b],[-a+.13,b],[-a,b-.1]]);
  const o = oval(.5,.5);
  o.holes.push(oval(.27,.37));
  return [
    path([[-.5,-.5],[-.5,.5],[.5,.5],[.5,.36],[-.26,.36],[-.26,.09],[.38,.09],[.38,-.05],[-.26,-.05],[-.26,-.5]]),
    o, path([[-.5,-.5],[-.14,0],[-.5,.5],[-.22,.5],[0,.18],[.22,.5],[.5,.5],[.14,0],[.5,-.5],[.22,-.5],[0,-.18],[-.22,-.5]]),
  ].map(s => plate(s, 1, 0, cream));
}
const letters = alphabet();

function fox() {
  const masonry = new Batch(), metal = new Batch(), rooms = new Batch(), glass = new Batch();
  const neon = new Batch(), bulbs = new Batch(), name = new Batch(), brass = new Batch();
  const batches = [masonry, metal, rooms, glass, neon, bulbs, name, brass];
  const wall = (a: P2, b: P2, n: number, front = false) => {
    const dx = b[0]-a[0], dz = b[1]-a[1], w = Math.hypot(dx,dz), step = w/n, turn = -Math.atan2(dz,dx);
    const x = (a[0]+b[0])/2, z = (a[1]+b[1])/2;
    // Each of the paired window strips ends in its own point just under the parapet.
    const half = (step-1.43)/4;
    const cap = new THREE.Shape();
    cap.moveTo(-half,0); cap.lineTo(0,.88); cap.lineTo(half,0); cap.lineTo(half,1.2); cap.lineTo(-half,1.2);
    const head = plate(cap,.36,-.08,stone);
    masonry.add(0,22.2,.66,w,26.8,.52,shade);
    masonry.add(0,6.74,.74,w,4.6,.58,stone);
    masonry.add(0,36.31,.2,w,1.94,.68,stone);
    for (const [y,h,d,c] of [[4.52,.23,.5,shade],[4.83,.33,.56,stone],[5.07,.15,.92,pale],
      [8.54,.67,.63,shade],[8.95,.19,.97,pale],[35.93,.24,.84,pale],[36.85,.26,.77,shade],[37.13,.27,1.1,pale]]) {
      masonry.add(0,y,.11,w+.16,h,d,c);
    }
    metal.add(0,4.01,.04,w,.88,.53,green);
    metal.add(0,3.57,-.06,w,.12,.69,iron);
    for (let i = 0; i <= n; i++) {
      const u = (i-n/2)*step, end = i === 0 || i === n;
      masonry.add(u,22.2,.2,end ? .88 : 1.07,26.7,.72,stone);
      masonry.add(u,6.78,.23,.99,3.43,.69,stone);
      masonry.add(u,36.37,-.25,.31,2.19,.33,pale);
      masonry.add(u,37.58,-.23,.18,end ? 1.45 : .65,.19,pale);
      if (!front || Math.abs(u) > 6) {
        metal.add(u,1.88,.18,.76,5.04,.74,green);
        metal.add(u,.24,.11,.89,1.27,.91,iron);
        metal.add(u,2.18,-.21,.44,2.66,.075,0x184443);
        brass.add(u,3.38,-.24,.67,.14,.14,gold);
      }
      if (i === n) break;
      const v = u + step/2;
      masonry.add(v,22.08,.22,.36,26.45,.52,pale);
      masonry.add(v,36.66,-.16,.26,1.88,.38,stone);
      for (const side of [-1,1]) {
        const t = v + side*(half+.18);
        masonry.parts.push(head.clone().translate(t,34.55,0).rotateY(turn).translate(x,0,z));
        metal.add(t,22.21,.35,2*half+.04,26.6,0,iron);
        for (let j = 0; j < 8; j++) {
          const h = 10.16 + j*3.25;
          const k = Math.floor(100*Math.abs(Math.sin(i*42.2 + j*17 + side*5.7 + n)*345.7 % 1));
          (k < 14 ? rooms : metal).add(t,h,.29,2*half-.1,2.17,0,tint[k%4]);
          metal.add(t,h+.06,.23,2*half,.082,0,0x181e27);
          if (k%5 === 1) metal.add(t,h+.83,.25,2*half-.1,.51,0,0x80837e);
          if (j < 7) {
            metal.add(t,h+1.18,.18,2*half,.105,0,0x414243);
            metal.add(t,h+1.62,.26,2*half-.34,.55,0,0x383834);
          }
        }
      }
      // A wider transom window on the second floor, with a raised band between the finials.
      glass.add(v,6.66,.27,step-1,2.92,0,0x7c98ac);
      (i%4 === 1 ? rooms : metal).add(v,6.66,.41,step-1,2.92,0,0x303e45);
      metal.add(v,5.27,.15,step-.91,.14,.25,iron);
      for (const s of [-1,1]) {
        metal.add(v+s*(step/2-.96),6.66,.2,.087,2.95,.11,iron);
        masonry.add(v+s*(step/2-.52),8.84,-.16,.17,1.04,.26,pale);
      }
      metal.add(v,7.39,.14,step-1,.09,.15,iron);
      for (let k = -3; k <= 3; k++) masonry.add(v+k*.5,8.52,-.25,k ? .17 : .48,k ? .32 : .5,.21,stone);
      if (front && Math.abs(v) < 6) continue;
      metal.add(v,2.1,1.52,step,4.9,.24,iron);
      metal.add(v,4.02,-.24,step-1.06,.39,.07,0x193437);
      metal.add(v,3.56,.91,step-.75,.24,1.3,iron);
      metal.add(v,3.05,.12,step-.76,.09,.13,iron);
      const door = i%3 === 1;
      // Stop the whole display case at each jamb. The double doors sit behind the glass line.
      const display = (at: number, width: number) => {
        metal.add(at,.2,.04,width,1.29,.42,0x3d4144);
        brass.add(at,.84,-.07,width,.09,.32,gold);
        glass.add(at,2.22,.24,width,2.81,0,0x547f8b);
        metal.add(at,1.04,.99,width,.53,.9,0x54433e);
        if (i%3 !== 2) rooms.add(at,2.04,1.34,width-(door ? .32 : .69),1.63,0,0x605040);
      };
      if (!door) display(v,step-.76);
      // The pavement climbs to the north, about 40 cm between the Woodward doors.
      const base = front ? .39-.01*v : x < 0 ? .65 : -.1;
      if (door) {
        glass.add(v,3.3,.24,1.8,.55,0,0x547f8b);
        metal.add(v,2.99,.37,1.82,.14,.62,green);
        brass.add(v,base+2.2,.49,1.8,.09,.15,gold);
      }
      for (const s of [-1,1]) {
        metal.add(v+s*(step/2-.42),2.15,.87,.16,3.63,1.28,iron);
        metal.add(v+s*(step/2-.44),2.18,.07,.15,2.84,.26,iron);
        if (!door) {
          if (i%3 !== 2) rooms.add(v+s*.88,2.88,.91,.73,.09,.07,cream);
          metal.add(v+s*.86,2.18,.13,.105,2.84,.17,green);
          continue;
        }
        const width = step/2-1.28, at = v+s*(.9+width/2), leaf = v+s*.45;
        display(at,width);
        rooms.add(at,2.88,.91,.62,.09,.07,cream);
        metal.add(v+s*.9,1.56,.72,.12,3.98,1.36,green);
        glass.add(leaf,1.32,.58,.9,3.3,0,0x506875);
        rooms.add(leaf,base+1.89,1.33,.46,.065,0,cream);
        metal.add(leaf,base-.05,.54,.89,.56,.12,green);
        brass.add(leaf,base+.22,.49,.89,.04,.11,gold);
        brass.add(v+s*.82,base+1,.52,.055,2.4,.12,gold);
        brass.add(v+s*.045,base+1,.51,.08,2.4,.13,gold);
        brass.add(leaf,base+1.06,.5,.9,.09,.12,gold);
        brass.add(v+s*.14,base+1.06,.36,.05,.53,.055,cream);
        for (const h of [.83,1.29]) brass.add(v+s*.14,base+h,.47,.048,.048,.22,gold);
      }
    }
    for (const k of batches) k.finish(x,z,turn);
  };

  // Woodward runs slightly obliquely to the two side streets.
  const a: P2 = [-29.9,-51.75], b: P2 = [31.2,-48.13], c: P2 = [30.95,-14], d: P2 = [-29.85,-14];
  const turn = -Math.atan2(b[1]-a[1],b[0]-a[0]), fx = (a[0]+b[0])/2, fz = (a[1]+b[1])/2;
  const front = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(fx,0,fz);
  wall(a,b,13,true); wall(b,c,7); wall(d,a,8);
  const back = new Facade().ring([a,b,c,d],29.8,36.6,{ style: 'brick', colour: stone, bay: 2.65, floor: 3.4, above: true, skip: [0,1,3] });
  masonry.parts.push(prism([a,b,c,d],36.57,36.85,0x686766));
  masonry.add(.5,37,-14,61.4,.68,.67,stone);
  metal.add(12,37.76,-20,7.6,1.96,4.5,0x78746e);
  metal.add(12,38.78,-20,8.05,.18,4.92,iron);
  for (let i = 0; i < 4; i++) metal.add(12,37.46+i*.25,-22.26,4.4,.13,.16,iron);
  // Keep the stepped brick mass and raised fly loft behind the offices.
  const hall = [prism([d,c,[30.5,50.7],[-29.8,49]],-1.2,30,0x99745a),prism(rect(34,22,0,32),29.8,36.5,0x96725b)];
  masonry.add(0,36.55,32,34.5,.28,22.5,0x676463);
  masonry.add(.5,30,-14.2,60.9,.3,.8,shade);
  for (const s of [-1,1]) {
    const x = s > 0 ? 30.82 : -29.86;
    masonry.add(x,29.8,17.5,.93,.42,63.5,shade);
    for (let j = 0; j < 9; j++) {
      const z = -11+j*7.25;
      hall.push(dye(box(.64,27.6,.76,x,13.1,z),0x85634f));
      if (j%3 === 0) {
        metal.add(x+s*.26,1.51,z+3.6,.56,4.38,3.4,0x494545);
        metal.add(x+s*.49,3.76,z+3.6,1.1,.19,3.77,iron);
      }
    }
  }
  masonry.finish(); metal.finish();

  // The doors sit behind the building line. A second row of lights is visible through them.
  metal.add(0,1.76,4.34,13.5,5.55,.44,0x401e1c);
  for (const s of [-1,1]) {
    brass.add(s*6.54,1.78,2.18,.34,5.48,4.41,0x705134);
    metal.add(s*6.33,1.53,.9,.11,4.42,1.67,iron);
  }
  for (let j = -2; j <= 2; j++) {
    const u = j*2.48;
    rooms.add(u,1.59,4.06,1.62,2.18,0,0x90532d);
    brass.add(u,1.9,3.91,.12,3.92,.17,gold);
    metal.add(u+1.24,1.57,3.13,.36,3.86,.38,0x592419);
    bulbs.add(u,2.55,3.26,.33,.43,-.33,cream);
    brass.add(u,3.16,3.26,.052,.89,.052,gold);
    for (const s of [-1,1]) {
      const x = u+s*.62;
      glass.add(x,1.38,1.56,1.18,3.58,0,0x354653);
      brass.add(x+s*.59,1.46,1.48,.12,3.98,.23,0x845b33);
      brass.add(x,.04,1.41,1.24,.76,.18,0x64452e);
      brass.add(x,1.24,1.38,1.23,.088,.14,gold);
      brass.add(u+s*.053,1.44,1.46,.087,3.64,.19,gold);
      brass.add(u+s*.18,1.24,1.28,.05,.61,.08,cream);
    }
  }
  for (const y of [2.68,3.17]) brass.add(0,y,1.4,13.22,.16,.25,gold);
  rooms.add(0,2.92,1.52,12.9,.42,0,0xb27844);
  metal.add(0,3.54,1.17,13.3,.66,.45,0x6b2522);
  metal.add(0,3.88,2.96,13.3,.38,2.91,iron);
  for (let j = -12; j <= 12; j++) bulbs.add(j*.5,3.44,.93,.13,.13,-.13,cream);

  // A folded marquee, with lit skirts and a fan of lamps across the soffit.
  const rim: P2[] = [[-7.3,0],[-7.3,-2],[-3.6,-6.5],[3.6,-6.5],[7.3,-2],[7.3,0]];
  metal.parts.push(front(prism(rim,4.01,7.56,0x253834)));
  brass.parts.push(front(prism(rim,3.86,4.01,gold)),front(prism(rim,7.56,7.78,gold)));
  metal.add(0,4.05,.89,13.26,.38,1.85,0x4a2a19);
  for (const k of batches) k.finish(fx,fz,turn);
  // Brass fans fill the two angled panels.
  const fan = new THREE.Shape();
  fan.moveTo(-.18,0); fan.lineTo(.18,0); fan.lineTo(.085,1.68); fan.lineTo(-.085,1.68);
  const ray = plate(fan,.064,-.21,gold);
  for (let i = 0; i < 5; i++) {
    const [ax,az] = rim[i], [bx,bz] = rim[i+1], dx = bx-ax, dz = bz-az;
    const w = Math.hypot(dx,dz), angle = -Math.atan2(dz,dx);
    const mid = new THREE.Vector3((ax+bx)/2,0,(az+bz)/2).applyAxisAngle(new THREE.Vector3(0,1,0),turn);
    for (const y of [4.24,7.37,7.63]) neon.add(0,y,-.06,w+.05,.096,.09,red);
    if (i !== 2) {
      metal.add(0,5.79,-.04,w-.38,2.6,.13,0x161f35);
      for (const y of [4.45,7.13]) for (let j = 0; j < w-.26; j+=.33) bulbs.add(j-w/2+.16,y,-.13,.14,.14,-.14,cream);
      for (const s of [-1,1]) brass.add(s*(w/2-.2),5.79,-.1,.093,2.61,.11,gold);
      if (w > 5) {
        for (let j = -4; j <= 4; j++) brass.parts.push(ray.clone().rotateZ(j*.32).translate(0,4.87,0).rotateY(angle+turn).translate(mid.x+fx,0,mid.z+fz));
        for (const s of [-1,1]) for (let j = 0; j < 3; j++) neon.add(s*(1.46+j*.24),4.91+j*.31,-.24,1.9-j*.48,.085,.08,red);
        bulbs.add(0,4.96,-.26,.65,.65,-.26,cream);
      }
    }
    for (const k of batches) k.finish(fx+mid.x,fz+mid.z,angle+turn);
  }
  for (let j = 0; j < 12; j++) {
    const z = 1.22-j*.66, n = Math.floor(Math.min(6.5,8.66+.8*z)/.48);
    for (let i = -n; i <= n; i++) bulbs.add(i*.48,3.84,z,.18,.16,-.18,cream);
  }
  for (const [i,g] of letters.entries()) name.parts.push(front(g.clone().scale(1.85,2.52,.19).rotateY(Math.PI).translate((1-i)*2.17,5.79,-6.49)));

  // The scalloped crown rises to a lantern at the foot of the blade.
  const crown = new THREE.Shape();
  crown.moveTo(-3.6,7.66); crown.lineTo(-1.1,7.96); crown.lineTo(0,8.82); crown.lineTo(1.1,7.96); crown.lineTo(3.6,7.66);
  metal.parts.push(front(plate(crown,.23,-6.49,green)));
  for (const s of [-1,1]) {
    for (const [x,y,u,h] of [[3.6,7.66,1.1,7.96],[1.1,7.96,0,8.82]]) {
      brass.parts.push(front(dye(bar([s*x,y,-6.45],[s*u,h,-6.45],.19,.19,8),gold)));
      neon.parts.push(front(dye(bar([s*x,y,-6.63],[s*u,h,-6.63],.069,.069,6),red)));
    }
  }
  for (const [r,t,h,y] of [[1.13,.77,1.46,7.73],[.67,.51,.83,9.23],[.41,.14,.92,10.1]]) {
    neon.parts.push(front(dye(rod(r,t,h,0,y,-5.13,12),red)));
    for (const [radius,at] of [[r,y],[t,y+h]]) brass.parts.push(front(dye(rod(radius+.1,radius+.1,.15,0,at,-5.13,12),gold)));
    bulbs.parts.push(front(dye(rod(t+.12,t+.12,.07,0,y+h+.04,-5.13,12),cream)));
  }
  for (const k of batches) k.finish(fx,fz,turn);

  // The faces meet at a narrow lit spine and open out towards the wall.
  const blade: P2[] = [[-.3,-4.76],[.3,-4.76],[2.3,-.96],[-2.3,-.96]];
  const edge = new Batch();
  metal.parts.push(front(prism(blade,7.76,29.18,0x531810)));
  brass.parts.push(front(prism(blade,29.18,29.38,gold)));
  for (const s of [-1,1]) {
    const angle = s*(Math.PI/2+Math.atan2(2,3.8));
    const mid = new THREE.Vector3(s*1.3,0,-2.86).applyAxisAngle(new THREE.Vector3(0,1,0),turn);
    neon.add(0,18.8,.03,3.66,20.14,.08,red);
    for (const [i,g] of letters.entries()) {
      const face = (w: number, h: number, z: number) => g.clone().scale(w,h,.09).translate(0,23.76-5.4*i,z)
        .rotateY(angle+turn).translate(fx+mid.x,0,fz+mid.z);
      metal.parts.push(dye(face(2.95,4.81,.06),0x521514));
      name.parts.push(face(2.64,4.48,.14));
    }
    for (const u of [-2,2]) {
      brass.add(u,18.8,.05,.25,20.83,.21,gold);
      edge.add(u,18.8,.18,.12,20.46,.09,green);
    }
    for (const y of [8.6,29]) {
      brass.add(0,y,.05,3.76,.22,.2,gold);
      edge.add(0,y,.17,4,.12,.09,green);
    }
    for (let j = -3; j <= 3; j++) brass.add(j*.42,27.66,.1,.18,1.53-.33*Math.abs(j),.13,gold);
    for (const k of [neon,brass,edge]) k.finish(fx+mid.x,fz+mid.z,angle+turn);
  }
  for (const s of [-1,1]) for (const y of [11.5,20,27.6]) metal.add(s*1.5,y,-.44,.22,.34,1.92,iron);
  brass.add(0,20.11,-4.77,.61,20.42,.43,gold);
  neon.add(0,19.94,-5,.45,19.86,.09,red);
  for (let k = 0; k < 40; k++) bulbs.add(0,10.74+k*.47,-5.08,.16,.16,-.16,cream);
  for (const y of [10.25,15.66,21.06,26.64,29.2,29.75,30.27]) {
    const r = y > 29 ? .52 : .41;
    bulbs.parts.push(front(dye(rod(r,r,.105,0,y,-4.77,12),cream)));
  }
  brass.parts.push(front(dye(rod(.35,.04,1.25,0,30.32,-4.77,12),gold)));
  for (const k of batches) k.finish(fx,fz,turn);

  // The sign over the north doors sits close to the parapet. Back each face
  // separately so the reverse letters don't shine through the frame.
  const tower = (g: THREE.BufferGeometry, r: number) => g.rotateY((r-.5)*Math.PI/2).translate(-6.5,0,-45.65);
  for (let r = 0; r < 4; r++) {
    const rail = (u: number, y: number, v: number, x: number, h: number, z: number, width: number) =>
      metal.parts.push(tower(dye(bar([u,y,v],[x,h,z],width,width,5),steel),r));
    rail(-2.22,36.82,2.22,-1.25,41.73,1.25,.13);
    rail(-1.25,41.73,1.25,-1.25,50.56,1.25,.082);
    for (const s of [-1,1]) rail(s*2.22,36.82,2.22,-s*1.25,41.73,1.25,.08);
    for (const [i,g] of letters.entries()) name.parts.push(tower(g.clone().scale(2.25,2.45,.17).translate(0,49.05-2.86*i,1.25),r));
    metal.parts.push(tower(dye(box(2.45,8.86,.1,0,46.15,1.21),iron),r));
    rail(-1.25,50.56,1.25,0,51.19,0,.08);
  }
  metal.parts.push(tower(dye(rod(.12,.08,.98,0,50.66,0),steel),0));
  for (let i = 0; i < 4; i++) bulbs.parts.push(tower(dye(box(.13,1.63,.13).rotateZ(i*Math.PI/4).translate(0,51.63,0),0xffbf52),0));

  const glazing = new THREE.Mesh(join(glass.parts), new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: .24, roughness: .13, transparent: true, opacity: .46, depthWrite: false,
  }));
  const detail = group(glazing, made(brass.parts,'copper'), back.mesh());
  for (const m of detail.children) m.castShadow = false;
  return group(made(masonry.parts,'stone'), made(hall,'brick'), made(metal.parts,'paint'), detail,
    lights(rooms.parts,0xffc881), lights(neon.parts,0xff1903), lights(name.parts,0xffdda1), lights(bulbs.parts,0xffb852),
    lights(edge.parts,0x34dcff));
}

export default [
  { name: 'Fox Theatre', lat: 42.3383317, lon: -83.0526900, look: 60, clear: 20,
    body: [[[-29.9,-51.75],[-6,-50.34],[-6.1,-48.94],[7.2,-48.15],[7.3,-49.55],[31.2,-48.13],[30.5,50.7],[-29.8,49]]],
    frontage: { width: 0, noParking: 0, free: [[-4,-53,4.6],[5,-52.5,4.6]],
      lights: [[-4,3.7,-53,37,11,0,0,1,.54,.2],[5,3.7,-52.5,37,11,0,0,1,.54,.2],[.95,5,-56.7,63,17,0,0,1,.17,.05]] },
    build: fox, move(o, _, night) {
      flood(o.children[0],night,0xffdab1,.23,29);
      flood(o.children[1],night,0xf9cea7,.09);
      flood(o.children[2],night,0xd9e3f6,.13);
      flood(o.children[3],night,0xd9e3f6,.13);
      shine(o.children[4],night,.2);
      shine(o.children[5],night,.32);
      shine(o.children[6],night,.77);
      shine(o.children[7],night,2.2);
      shine(o.children[8],night,1.1);
    } },
] satisfies Landmark[];
