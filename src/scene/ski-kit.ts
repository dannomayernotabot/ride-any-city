import * as THREE from 'three';
import { bar, box, dye, join, rod } from './models';

const black = 0x161e29, navy = 0x25374a, steel = 0xa8b8c5, ivory = 0xede5d4, ember = 0xe75426;
type V = [number, number, number];
const paint = (g: THREE.BufferGeometry, c: number, shine = c === steel ? 1 : 0) => dye(g, c, { name: 'finish', value: shine });

/** Stitch rows from left to right, then from front to back. */
function sheet(rows: V[][], c: number, shine = 0) {
  const g = new THREE.BufferGeometry(), index = [], n = rows[0].length;
  for (let i = 1; i < rows.length; i++) for (let j = 1; j < n; j++) {
    const k = i * n + j;
    index.push(k - n - 1, k - 1, k, k, k - n, k - n - 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  g.setIndex(index); g.computeVertexNormals();
  return paint(g, c, shine);
}

/** Half width, rise and core thickness along the ski. The steel edge follows the whole sidecut. */
function blade() {
  const ribs = [
    [-.98,.004,.092,.008],[-.974,.029,.083,.008],[-.958,.049,.065,.009],[-.93,.063,.045,.009],
    [-.89,.069,.025,.01],[-.84,.07,.011,.011],[-.77,.068,.003,.012],[-.68,.064,0,.013],
    [-.58,.059,0,.014],[-.45,.054,0,.015],[-.3,.049,0,.018],[-.15,.046,0,.02],[0,.045,0,.02],
    [.18,.046,0,.02],[.31,.048,0,.017],[.45,.052,0,.015],[.58,.057,0,.013],[.68,.061,0,.012],
    [.73,.062,.002,.011],[.78,.06,.009,.01],[.81,.054,.021,.009],[.826,.042,.031,.008],[.83,.023,.034,.008],
  ];
  const strip = (a: V, b: V, c: number, shine = 0) => sheet(ribs.map(([z, w, y, h]) =>
    [a, b].map(([x, t, lift]): V => [x * w, y + h * t + lift, z])), c, shine);
  const parts = [strip([1,0,0], [-1,0,0], black), strip([-.89,1,0], [.89,1,0], ember, 2)];
  for (const e of [-1, 1]) {
    const edge: V[] = [[e,0,0],[e,0,.003],[e,.85,0],[e*.89,1,0]];
    for (let k = 0; k < 3; k++) parts.push(strip(edge[e > 0 ? k+1 : k], edge[e > 0 ? k : k+1], [steel, navy, ivory][k], k ? 0 : 1));
    const [z, w, y, h] = ribs[e > 0 ? ribs.length - 1 : 0];
    parts.push(paint(box(2*w,h,.002,0,y+h/2,z), navy));
  }
  return parts;
}

// Rounded sections of a boot or a binding, from sole to cuff. Each gives height, half width, front and back.
function shell(c: number, ...rows: [number, number, number, number][]) {
  return sheet(rows.map(([y,w,a,b]) => Array.from({ length: 17 }, (_, i): V => {
    const u = -i * Math.PI / 8, round = (x: number) => Math.sign(x) * Math.abs(x) ** .71;
    return [w * round(Math.sin(u)), y, (a+b + (b-a)*round(Math.cos(u))) / 2];
  })), c);
}

/** The foot stays locked to the ski. The cuff above the ankle hinges with the shin. */
export const ankle = new THREE.Vector3(0, .144, .049);
export function equipment() {
  const ski = blade(), cuff = [
    shell(navy, [-.027,.061,-.065,.06],[.018,.067,-.081,.069],[.13,.075,-.09,.073],[.16,.072,-.088,.07]),
    shell(black,[.13,.076,-.091,.074],[.166,.076,-.091,.074],[.17,.049,-.057,.047]),
    shell(ember,[.117,.076,-.091,.074],[.132,.076,-.091,.074]),
  ];
  ski.push(
    paint(box(.076,.018,.466,0,.028,-.008), black),
    shell(steel,[.034,.044,-.164,.148],[.046,.044,-.164,.148]),
    shell(black,[.044,.051,-.16,.146],[.069,.057,-.16,.146]),
    shell(ivory,[.067,.056,-.153,.135],[.089,.061,-.146,.128],[.112,.061,-.119,.12],[.132,.06,-.061,.119],[.17,.057,-.029,.113],[.175,0,.03,.031]),
    shell(navy,[.035,.045,-.242,-.14],[.061,.047,-.24,-.135],[.087,.039,-.214,-.151],[.092,0,-.18,-.179]),
    shell(black,[.035,.043,.132,.226],[.077,.044,.125,.214],[.11,.037,.124,.189],[.122,0,.16,.161]),
    paint(box(.068,.025,.097).rotateX(-.55).translate(0,.132,.197), navy),
    paint(box(.07,.013,.045).rotateX(-.55).translate(0,.159,.221), ember),
    paint(box(.066,.012,.036,0,.092,-.19), steel),
  );
  for (const e of [-1, 1]) {
    ski.push(paint(box(.02,.035,.055,e*.04,.077,-.142), black),
      paint(bar([e*.04,.073,.17],[e*.052,.031,.098],.005), steel),
      paint(bar([e*.052,.031,.098],[e*.053,.039,.029],.007), navy));
    cuff.push(paint(bar([e*.062,0,0],[e*.071,0,0],.018), steel), paint(bar([e*.07,0,0],[e*.073,0,0],.009), black));
  }
  for (const [z,y] of [[-.092,.122],[-.047,.144]]) ski.push(paint(box(.103,.012,.019,0,y,z), navy), paint(box(.07,.009,.014,0,y+.008,z), steel));
  for (const h of [.038,.089]) {
    cuff.push(shell(steel, [h,.075,-.093,.076],[h+.014,.075,-.093,.076]),
      paint(box(.077,.025,.014,0,h+.007,-.092), black), paint(box(.055,.014,.009,0,h+.007,-.102), ember));
  }
  return { ski: join(ski), cuff: join(cuff) };
}

export function staff() {
  const parts = [
    paint(rod(.005,.009,1.06,0,-1.13), navy), paint(rod(.008,.009,.29,0,-.36), ember),
    paint(rod(.01,.01,.035,0,-.36), ivory), paint(rod(.022,.018,.15,0,-.076), black),
    paint(rod(.025,.024,.013,0,.069), ember), paint(rod(.026,.021,.015,0,-.08), black),
    paint(rod(.003,.007,.053,0,-1.15), steel), paint(rod(.014,.009,.045,0,-1.092), black),
    paint(new THREE.TorusGeometry(.042,.005,5,18).rotateX(Math.PI/2).translate(0,-1.077,0), black),
  ];
  for (let i = 0; i < 3; i++) parts.push(paint(box(.009,.006,.084,0,-1.077).rotateY(i*Math.PI/3), black));
  // A closed webbing loop around the glove, returning to the head of the grip.
  const loop = new THREE.CatmullRomCurve3([[0,.076,0],[.045,.049,.062],[.05,.003,.112],[0,-.031,.127],[-.05,.003,.112],[-.045,.049,.062]].map(p => new THREE.Vector3(...p)), true);
  parts.push(paint(new THREE.TubeGeometry(loop,24,.006,5,true), black));
  return join(parts);
}

/** In the helmet's rest coordinates. A curved mirrored lens with room for the bridge of the nose. */
export function goggles() {
  const parts = [], rows = (n: number, point: (t: number) => V) => Array.from({ length: n+1 }, (_, i) => point(i*2/n-1));
  for (const [from,to,c] of [[-.021,-.015,black],[-.015,-.009,ember],[-.009,.014,navy],[.014,.021,black]]) {
    parts.push(sheet([from,to].map(h => rows(40,t => {
      const a = -t*2.18, r = 1 + .069*Math.sin(2*a)**2;
      return [.112*r*Math.sin(a),1.728+h+.006*Math.cos(a),-.026+.137*r*Math.cos(a)];
    })), c));
  }
  for (const glass of [false,true]) {
    const lens = (y: number, d: number) => rows(32,t => {
      const a = t*(glass ? 1.13 : 1.24), cut = .021*Math.exp(-t*t*32);
      return [(.112+d)*Math.sin(a),1.702 + y*((glass ? .039 : .046)-.013*t**6) + Math.max(0,-y)*cut, -.05-(.135+d-.009*y*y)*Math.cos(a)];
    });
    parts.push(sheet(glass ? [-1,-.6,0,.6,1].map(y=>lens(y,.004)) : [lens(-1,-.035),lens(-1,0),lens(1,0),lens(1,-.035)], glass ? 0x257696 : black, glass ? 3 : 0));
  }
  for (const e of [-1,1]) parts.push(paint(box(.019,.049,.027,e*.105,1.726,-.071),black), paint(box(.006,.032,.014,e*.116,1.726,-.071),steel));
  return join(parts);
}
