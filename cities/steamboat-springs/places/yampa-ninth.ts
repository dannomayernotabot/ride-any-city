import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, Facade, flood, group, join, lights, made, plate, rect, rod, shine, type P3, type Parts } from '../../../src/landmarks/kit';
import { WARES } from '../../../src/shared/locals';

const iron = 0x242627, brass = 0xd39a53, amber = 0xffe4ae, cedar = 0x98522f, navy = 0x1c405c, oxblood = 0x602c25;

// Keep the bike above the parked cars, with both tyres on the rail.
function hardtail(parts: Parts, rail: number) {
  const paint = 0xff9228, alloy = 0xc8c5b4;
  const put = (g: THREE.BufferGeometry, colour: number) => parts.push(dye(g.translate(-1.1, rail + .375, -.78), colour));
  const tube = (a: P3, b: P3, r: number, c = paint) => put(bar(a, b, r, r, 6), c);
  for (const x of [-.56, .56]) {
    put(new THREE.TorusGeometry(.331, .044, 6, 32).translate(x, 0, 0), 0x141718);
    put(new THREE.TorusGeometry(.292, .015, 4, 32).translate(x, 0, 0), alloy);
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      tube([x, 0, i % 2 ? -.04 : .04], [x + .29 * Math.cos(a), .29 * Math.sin(a), 0], .004, alloy);
    }
    tube([x, 0, -.065], [x, 0, .065], .035, iron);
  }
  const crank: P3 = [.11, -.052, 0], seat: P3 = [.22, .34, 0], head: P3 = [-.38, .49, 0];
  tube(crank, seat, .032); tube(seat, head, .032); tube(crank, [-.42, .37, 0], .046);
  tube([-.42, .37, 0], head, .042); tube(head, [-.43, .6, 0], .02, iron);
  tube([-.43, .6, -.32], [-.43, .6, .32], .02, iron);
  tube(seat, [.28, .55, 0], .023, alloy); put(box(.25, .056, .135, .25, .56), iron);
  for (const s of [-1, 1]) {
    const rear: P3 = [.56, 0, .055 * s];
    tube(crank, rear, .018); tube(seat, rear, .017);
    tube([-.56, 0, .055 * s], [-.48, .21, .055 * s], .025, iron);
    tube([-.48, .21, .055 * s], [-.42, .38, .055 * s], .018, alloy);
    tube([.11, -.052, .1 * s], [.11, -.052 + s * .145, .1 * s], .014, alloy);
    put(box(.09, .025, .12, .11, -.052 + s * .145, .14 * s), iron);
  }
  put(new THREE.TorusGeometry(.086, .016, 5, 16).translate(.11, -.052, -.084), iron);
  for (const s of [-1, 1]) tube([.11, -.052 + .086 * s, -.08], [.56, .036 * s, -.08], .008, iron);
}

// Plain letters across the fascia and, for the awning, on the two short returns.
function lettering(shop: boolean) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, parts: Parts = [];
  canvas.width = 1024; canvas.height = 128;
  function word(text: string, width: number, height: number, y: number, z: number, x = 0) {
    const left = x ? 800 : 0, span = x ? 224 : shop ? 800 : 1024;
    if (x >= 0) {
      g.save(); g.font = shop ? '900 100px Arial, sans-serif' : 'bold 100px Georgia, serif';
      g.fillStyle = shop ? '#fff6dd' : '#ffdea2';
      g.translate(left + span / 2, 112); g.textAlign = 'center';
      g.scale((span - 18) / g.measureText(text).width, 96 / g.measureText(text).actualBoundingBoxAscent);
      g.fillText(text, 0, 0); g.restore();
    }
    const p = new THREE.PlaneGeometry(width, height), uv = p.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setX(i, (left + uv.getX(i) * span) / canvas.width);
    parts.push(p.rotateY(x ? Math.sign(x) * Math.PI / 2 : Math.PI).translate(x, y, z));
  }
  if (shop) {
    word('BACKDOOR SPORTS', 6.35, .63, 2.93, -1.69);
    for (const s of [1, -1]) word('BIKES', 1.19, .46, 2.93, -1.01, s * 3.49);
  } else word('MOUNTAIN TAP BREWERY', 7.72, .57, 3.02, -.49);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const o = new THREE.Mesh(join(parts), new THREE.MeshLambertMaterial({ map, emissiveMap: map, alphaTest: .35 }));
  o.userData.ownMap = true;
  return o;
}

// Each origin is the centre of one shopfront. The map keeps both buildings and the other bays along Yampa.
function front(shop: boolean) {
  const wood: Parts = [], steel: Parts = [], lamps: Parts = [];
  const put = (c: number, x: number, y: number, z: number, w: number, h: number, d: number, into = wood) =>
    into.push(dye(box(w, h, d, x, y, z), c));
  const colour = shop ? navy : oxblood, width = shop ? 10.04 : 8.55, door = shop ? -3.36 : 0;
  const beam = (a: P3, b: P3, r: number) => steel.push(dye(bar(a, b, r, r, 8), iron));
  // A deep casing, a narrow metal drip edge, and a sill proud of the jambs.
  for (const s of [-1, 1]) {
    put(colour, s * (width / 2 - .1), 1.18, -.15, .2, shop ? 2.86 : 3.3, .42);
    put(cedar, door + s * .76, 1.2, -.18, .17, 2.95, .46);
    put(brass, door + s * .68, 1.24, -.405, .035, 2.43, .05, steel);
    put(iron, door + s * .61, 1.2, -.18, .09, 2.4, .14, steel);
  }
  put(iron, door, 2.38, -.18, 1.26, .12, .14, steel);
  put(iron, door, .16, -.19, 1.28, .26, .1, steel);
  put(0x89857a, door, .026, -.29, 1.4, .14, .62, steel);
  for (const y of [.82, 1.28]) beam([door + .49, y, -.04], [door + .49, y, -.31], .023);
  steel.push(dye(rod(.026, .026, .58, door + .49, .76, -.31), brass));
  put(colour, 0, 2.53, -.13, width, .23, .4);
  put(brass, 0, 2.435, -.34, width, .048, .06);
  const pane = (x: number, w: number) => {
    put(colour, x, .05, -.13, w, .89, .38);
    put(cedar, x, .24, -.33, w - .08, .38, .065);
    for (const y of [.15, .31]) put(0x703820, x, y, -.364, w - .08, .012, .008);
    put(iron, x, .49, -.23, w, .09, .54);
    put(iron, x, 2.03, -.22, w, .057, .1);
    if (!shop) put(iron, x + Math.sign(x) * .28, 1.49, -.21, .065, 1.93, .11);
  };
  if (shop) {
    pane(3.29, 3.11); pane(-.43, 4.08); pane(-4.55, .69);
    put(cedar, 1.65, 1.28, -.18, .19, 2.64, .42);
    put(cedar, -1.65, 1.28, -.18, .16, 2.64, .42);
    // Pairs of skis and bindings, fanned out behind the rack.
    const ski = new THREE.Shape();
    ski.moveTo(-.07, 0); ski.quadraticCurveTo(-.035, .8, -.074, 1.56);
    ski.bezierCurveTo(-.074, 1.78, .074, 1.78, .074, 1.56);
    ski.quadraticCurveTo(.035, .8, .07, 0);
    for (let i = 0; i < 8; i++) {
      const pair = i >> 1, x = 2.39 + pair * .55 + i % 2 * .17, a = (pair - 1.5) * -.119;
      const c = [0xd84126, 0xf4bb44, 0x4994a3, 0xf1ddac][pair];
      const part = (g: THREE.BufferGeometry) => steel.push(g.rotateZ(a).translate(x, .51, -.31));
      part(plate(ski, .037, 0, c, 5).scale(1, [.95, 1.06, 1, .9][pair], 1));
      for (const h of [.56, .91]) {
        part(dye(box(.101, .147, .082, 0, h, -.037), iron));
        part(dye(box(.094, .036, .026, 0, h, -.085), 0xc8c5b4));
      }
    }
    for (const y of [.61, 1.39]) put(cedar, 3.29, y, -.41, 3.23, .084, .095);
    const rail = 1.18;
    put(iron, -1.1, rail - .045, -.64, 2.36, .09, .51, steel);
    for (const x of [-1.66, -.54]) {
      put(iron, x, rail / 2 - .1, -.68, .076, rail + .1, .08, steel);
      beam([x, .42, -.68], [x, .42, -.32], .035);
      beam([x, rail - .07, -.85], [x, .42, -.37], .025);
    }
    hardtail(steel, rail);

    // A shallow timber truss above the canvas. Leave the roof and its snow alone.
    put(cedar, 0, 4.13, -.15, 6.34, .2, .34);
    put(cedar, 0, 5.64, -.14, .21, 3, .29);
    for (const s of [-1, 1]) {
      wood.push(dye(box(5.68, .2, .26).rotateZ(-s * .735).translate(s * 2.1, 5.17, -.13), cedar));
      wood.push(dye(box(2.41, .155, .25).rotateZ(-s * .64).translate(s * .96, 4.92, -.12), cedar));
      beam([s * 3.26, 2.21, -.21], [s * 3.26, 2.67, -1.61], .032);
      put(navy, s * 3.44, 2.93, -.85, .075, .77, 1.64, steel);
      const end = new THREE.Shape();
      end.moveTo(0, 3.3); end.lineTo(1.66, 3.3); end.lineTo(0, 3.66);
      steel.push(plate(end, .04, 0, navy).rotateY(Math.PI / 2).translate(3.44 * s - .02, 0, 0));
    }
    steel.push(dye(box(6.97, .076, 1.71).rotateX(-.21).translate(0, 3.49, -.84), navy));
    put(navy, 0, 2.93, -1.63, 6.96, .78, .094, steel);
    for (const y of [2.56, 3.3]) put(amber, 0, y, -1.675, 6.98, .042, .038, steel);
    put(iron, 0, 2.62, -.82, 6.9, .078, .16, steel);
    for (const x of [-2.94, -1.1, 2.94]) put(amber, x, 2.58, -.82, .54, .05, .12, lamps);
  } else {
    // Keep the neighbouring downpipes and shop glass. Each reveal projects from the existing room.
    for (const s of [-1, 1]) {
      pane(s * 2.48, 3.28);
      put(cedar, s * 1.46, 1.24, -.14, .14, 2.56, .36);
      put(iron, s * 2.48, 1.08, -.21, 3.3, .052, .085);
    }
    put(iron, 0, 3.02, -.23, width, .96, .48);
    for (const y of [2.59, 3.45]) put(brass, 0, y, -.47, width, .05, .08, steel);
    put(cedar, 0, 3.54, -.28, width + .1, .12, .68);
    // A single enamel shade on an iron arm.
    beam([0, 2.56, -.32], [0, 2.56, -.91], .028);
    steel.push(dye(rod(.25, .081, .14, 0, 2.4, -.91, 16), iron));
    lamps.push(dye(rod(.137, .159, .068, 0, 2.34, -.91, 12), amber));
  }
  const letters = lettering(shop);
  const o = group(made(wood, 'wood'), made(steel, 'paint'), letters, lights(lamps, 0xffcf89));
  // Dress the two display bays only. Leave the book's glazed door and side windows clear.
  if (shop) {
    const room = new Facade().ring(rect(6.56, .08, 1.63, -.09), .055, 2.6,
      { style: 'glass', colour: 0x645140, bay: 3.27, floor: 2.6, shop: true, seed: .59, skip: [1, 2, 3] }).mesh();
    // Preserve the seed as in furnishShop.
    const info = room.geometry.attributes.info;
    for (let i = 0; i < info.count; i++) info.setZ(i, info.getZ(i) + WARES.dress);
    o.add(room);
  }
  o.userData.ink = letters.material.emissive;
  return o;
}

const move: Landmark['move'] = (o, _time, night) => {
  flood(o, night, 0xffca89, .23, 4); shine(o, night, 1.65);
  o.userData.ink.setRGB(.35 + .64 * night, .34 + .45 * night, .31 + .25 * night);
};

export default [
  { name: 'Backdoor Sports frontage', lat: 40.4857367, lon: -106.8365264, look: 35.87,
    body: [[[-2.35,-.92],[.15,-.92],[.15,0],[-2.35,0]]], build: () => front(true), move },
  { name: 'Mountain Tap frontage', lat: 40.4864785, lon: -106.837164, look: 217.76, build: () => front(false), move },
] satisfies Landmark[];
