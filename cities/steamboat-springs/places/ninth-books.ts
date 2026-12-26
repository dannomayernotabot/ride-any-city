import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { bar, box, dye, Facade, flood, group, join, lights, made, rect, shine, type Parts } from '../../../src/landmarks/kit';
import { hash } from '../../../src/shared/geo';

// Origin at the corner. +x follows Lincoln, +z runs downhill along Ninth.
// The book supplies the glass doors, rooms, signs and solid walls even before the trim arrives.
const green = 0x214539, blue = 0x274662, gold = 0xe7bc6e, red = 0xa4482e, cream = 0xffedc4, dark = 0x302721;

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
function letters(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, width: number) {
  g.save(); g.translate(x, y); g.scale(size / 40, size / 40);
  g.font = 'bold 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = colour; g.fillText(text, 0, 0, width * 40 / size); g.restore();
}

// One strip of artwork. Paint each design once and reuse its place on the strip in several windows.
function prints() {
  const sheet = document.createElement('canvas'), parts: Parts = [], scale = 224;
  sheet.width = 2688; sheet.height = 192;
  const g = sheet.getContext('2d')!;
  let left = 4;
  function print(w: number, h: number, draw: Draw) {
    const u = left;
    left += Math.ceil(w * scale) + 8;
    g.save(); g.translate(u, 4); g.scale(scale, scale); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    draw(g, w, h); g.restore();
    return (turn: number, x: number, y: number, z: number) => {
      const face = new THREE.PlaneGeometry(w, h), uv = face.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setXY(i, (u + uv.getX(i) * w * scale) / sheet.width, 1 - (4 + (1 - uv.getY(i)) * h * scale) / sheet.height);
      parts.push(face.rotateY(turn).translate(x, y, z));
    };
  }
  function mesh() {
    const map = new THREE.CanvasTexture(sheet);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const o = new THREE.Mesh(join(parts), new THREE.MeshLambertMaterial({ map, emissiveMap: map, alphaTest: .4 }));
    o.userData.ownMap = true;
    return o;
  }
  return { print, mesh };
}

// Each case has its own shelf. The glass jars and the cutout sweets above them share one small atlas.
const sweets = ['#b43638', '#589994', '#f5ae4d', '#d86e73', '#89a347', '#9f5145'];
const jars: Draw = (g, w, h) => {
  const n = 10, jar = w / n;
  for (let i = 0; i < n; i++) {
    const x = i * jar, y = .075 + .028 * (i % 3);
    g.fillStyle = '#ae9878'; g.fillRect(x + .026, y, jar - .052, h - y);
    g.fillStyle = '#f5e0ad'; g.fillRect(x + .042, y - .04, jar - .084, .05);
    g.fillStyle = '#7c4c32'; g.fillRect(x + .035, y + .01, jar - .07, .026);
    for (let k = 0; k < 54; k++) {
      g.fillStyle = k % 7 === 0 ? '#ffe9b7' : sweets[(i + (k % 3 ? 0 : 1)) % sweets.length];
      g.beginPath(); g.arc(x + .052 + (k * .283 % 1) * (jar - .104), h - .027 - (k * .623 % 1) * (h - y - .105), .026, 0, 7); g.fill();
    }
    g.fillStyle = '#fff9dcaa'; g.fillRect(x + .042, y + .05, .018, h - y - .073);
    g.fillStyle = '#fff1cb'; g.fillRect(x + .07, h * .54, jar - .14, .075);
    g.fillStyle = '#854132'; g.fillRect(x + .09, h * .6, jar - .18, .014);
  }
};
const swirl = (ink: string): Draw => (g, w) => {
  const r = w / 2;
  g.translate(r, r); g.fillStyle = '#fff2c3';
  g.beginPath(); g.arc(0, 0, r - .01, 0, 7); g.fill(); g.clip();
  g.beginPath(); g.strokeStyle = ink; g.lineWidth = .038;
  for (let i = 0; i < 100; i++) g.lineTo(i * .0028 * Math.cos(i * .21), i * .0028 * Math.sin(i * .21));
  g.stroke();
};
const cover = (title: string, sky: string, i: number): Draw => (g, w, h) => {
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffdda1'; g.beginPath(); g.arc(i % 2 ? .17 : .085, .15, i % 3 ? .032 : .056, 0, 7); g.fill();
  for (let j = 0; j < 3; j++) {
    g.fillStyle = (i % 2 ? ['#ffaa74', '#bb5734', '#482832'] : ['#fee5c1', '#748b88', '#244353'])[j];
    g.beginPath(); g.moveTo(0, h);
    for (let k = 0; k < 8; k++) g.lineTo(k * w / 7, .2 + .043 * j + .05 * Math.sin(k * (i + 1.1) + j * 2));
    g.lineTo(w, h); g.fill();
  }
  if (i % 2) {
    for (const x of [.05, .09, .19]) for (let y = .195 + hash(i, x * 100) * .06; y < h; y += .034) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - .03, y + .065); g.lineTo(x + .03, y + .065); g.fill();
    }
  }
  letters(g, title, w / 2, i % 3 === 1 ? .296 : .058, .052, '#fff0ca', w * .86);
  g.fillStyle = '#201a2345'; g.fillRect(.008, 0, .012, h);
};

// All the narrow pieces of wood, including the window bars, in one draw.
function joinery() {
  const cube = box(1, 1, 1), p = cube.attributes.position, c = new THREE.Color();
  const xyz: number[] = [], rgb: number[] = [], index: number[] = [];
  function put(colour: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const start = xyz.length / 3;
    c.setHex(colour);
    for (let i = 0; i < p.count; i++) {
      xyz.push(x + w * p.getX(i), y + h * p.getY(i), z + d * p.getZ(i));
      rgb.push(c.r, c.g, c.b);
    }
    for (const i of cube.index!.array) index.push(start + i);
  }
  function mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    g.setIndex(index); g.computeVertexNormals();
    return made([g], 'wood');
  }
  return { put, mesh };
}

function shops() {
  const wood = joinery(), cloth: Parts = [], bulbs: Parts = [], glass: Parts = [], rooms = new Facade(), art = prints();
  const print = (w: number, h: number, draw: Draw) => {
    const face = art.print(w, h, draw);
    return (side: boolean, x: number, y: number, out: number) => side ? face(-Math.PI / 2, -.08 - out, y, x) : face(Math.PI, x, y, .09 - out);
  };
  const row = print(2.56, .4, jars), pops = sweets.slice(0, 3).map(k => print(.49, .49, swirl(k)));
  const covers = ['YAMPA', 'WEST', 'ROUTT', 'ASPEN', 'TRAILS', 'DUSK'].map((title, i) =>
    print(.24, .35, cover(title, ['#266175', '#b85134', '#50745a', '#64899c', '#915437', '#51384d'][i], i)));
  const spines = [red, gold, blue, cream, green, 0x892f27, 0x548385];
  for (const side of [false, true]) {
    // Distance along the storefront from the corner, height, projection from the window.
    const put = (colour: number, x: number, y: number, out: number, w: number, h: number, d: number) =>
      side ? wood.put(colour, -.08 - out, y, x, d, h, w) : wood.put(colour, x, y, .09 - out, w, h, d);
    const length = side ? 43.12 : 15.42, centre = length / 2;
    const siding = 0x30453e;
    // Step the siding down with the shop signs on Ninth.
    const bottom = side ? 3.62 : 4.12;
    put(siding, centre - .14, (bottom + 4.54) / 2, .13, length + .28, 4.54 - bottom, .26);
    if (side) put(siding, (8.69 + length) / 2, 3.34, .13, length - 8.69, .56, .26);
    put(siding, centre - .14, 6.66, .13, length + .28, .42, .26);
    let edge = -.28;
    // Tall pairs over Lincoln, then groups of three divided by wider strips of siding.
    const bays = side ? 5 : 3, span = length / bays;
    for (let i = 0; i < bays; i++) {
      const mid = span * (i + .5), n = side ? 3 : 2, wide = side ? 1.42 : 1.54;
      for (let j = 0; j < n; j++) {
        const x = mid + (j - (n - 1) / 2) * (side ? 2.21 : 1.91);
        const left = x - wide / 2;
        put(siding, (edge + left) / 2, 5.495, .13, left - edge, 1.91, .26);
        edge = x + wide / 2;
        // The casing stands 15 cm ahead of the glass. Only the outward face of each room is visible.
        rooms.ring(side ? rect(.1, wide, -.14, x) : rect(wide, .1, x, .03), 4.54, 6.45,
          { style: 'glass', colour: 0x384851, bay: wide, floor: 1.91, above: true, seed: .1 + hash(i, j) * .8, skip: side ? [0, 1, 2] : [1, 2, 3] });
        for (const s of [-1, 1]) {
          put(cream, x + s * (wide / 2 - .04), 5.5, .156, .085, 1.92, .09);
          put(gold, x + s * (wide / 2 + .046), 5.5, .274, .1, 1.94, .085);
          put(cream, x, 5.5 + s * .91, .156, wide, .09, .09);
        }
        put(cream, x, 5.9, .16, wide, .068, .06);
        put(cream, x, 5.49, .16, .05, 1.84, .055);
        put(dark, x, 4.465, .23, wide + .36, .16, .33);
        put(gold, x, 4.53, .28, wide + .4, .086, .36);
        put(red, x, 6.53, .25, wide + .29, .17, .23);
        put(gold, x, 6.62, .28, wide + .41, .065, .32);
      }
    }
    put(siding, (edge + length) / 2, 5.495, .13, length - edge, 1.91, .26);
    // Projecting cap and drip edge. The winter material lays snow on their upper faces.
    put(green, centre - .17, 7.02, .22, length + .34, .43, .36);
    put(gold, centre - .21, 6.87, .33, length + .42, .072, .23);
    put(red, centre - .27, 7.26, .22, length + .54, .14, .68);
    put(dark, centre - .31, 7.39, .19, length + .62, .14, .9);
    put(0xb7b7aa, centre - .32, 7.49, .19, length + .64, .068, .94);
    for (let i = 0; i < bays * 6; i++) put(gold, (i + .35) * span / 6, 7.1, .43, .16, .18, .16);
    put(gold, .04, 5.49, .28, .29, 2.69, .17);
    put(gold, length - .1, 5.49, .27, .15, 2.67, .11);
    put(green, centre - .14, 4.2, .19, length + .28, .19, .48);
    put(gold, centre - .17, 4.3, .29, length + .34, .065, .37);

    // Frame the doors the map already sets back. Keep the stoops and the space for the bike rack.
    const front = (x: number, y: number, width: number, colour: number, ends = true) => {
      const half = width / 2, books = colour === blue;
      // Leave room for a bench when the street gets one on Lincoln.
      const depth = side ? 1 : .32;
      const trim = (k: number, t: number, high: number, out: number, w: number, h: number, d: number) =>
        put(k, t, y + high, out * depth, w, h, d * depth);
      for (const s of [-1, 1]) {
        const jamb = x + s * .81, end = x + s * half;
        put(colour, jamb, y + 1.27, .19, .16, 2.75, .42);
        put(gold, jamb, y + 1.3, .41, .045, 2.62, .036);
        if (ends) {
          put(colour, end, y + 1.44, .19, .29, 4.02, .43);
          put(gold, end, y + 1.48, .415, .068, 3.85, .042);
        }
        const w = half - .93, at = x + s * (.87 + w / 2);
        trim(colour, at, .06, .19, w, 1.12, .38);
        trim(dark, at, .63, .22, w, .1, .45);
        trim(gold, at, .69, .22, w, .055, .5);
        trim(colour, at, 2.16, .375, w, .06, .067);
        for (const j of [-1, 0, 1]) trim(gold, at + j * w / 4, 2.36, .37, .035, .38, .048);
        trim(colour, x + s * width / 6, 1.62, .37, .084, 1.89, .1);
        const pane = new THREE.PlaneGeometry(w, 1.44);
        glass.push(dye(side ? pane.rotateY(-Math.PI / 2).translate(-.435, y + 1.42, at) : pane.rotateY(Math.PI).translate(at, y + 1.42, -.025), 0x9fb5c1));
        const display = x + s * width / 3;
        const lamp = side ? box(.065, .032, 2.3, -.38, y + 2.49, display) : box(2.3, .032, .065, display, y + 2.49, -.21);
        bulbs.push(dye(lamp, cream));
        trim(dark, display, 1.16, .17, 2.59, .057, .29);
        trim(gold, display, 1.175, .32, 2.6, .029, .024);
        if (books) {
          // Uneven spines below, a few jackets facing the street above.
          const seed = Math.round(display * 10);
          for (let j = 0; j < 39; j++) {
            const t = display + (j - 19) * .064, h = .23 + .14 * hash(seed, j);
            put(spines[Math.floor(hash(seed, j, 1) * 7)], t, y + .72 + h / 2, .17, .058, h, .2);
            put(cream, t, y + .66 + h, .274, .04, .014, .014);
          }
          for (let j = 0; j < 6; j++) {
            const t = display + (j - 2.5) * .42, stack = Math.floor(hash(seed, j, 2) * 6);
            for (let k = 0; k < stack; k++) put(spines[(seed + j + k) % 7], t + Math.sin(k) * .018, y + 1.21 + k * .043, .17, .32, .042, .23);
            if (stack > 3) continue;
            const high = y + 1.364 + stack * .043;
            put(cream, t, high, .17, .236, .35, .064);
            covers[(j + seed) % 6](side, t, high, .211);
          }
        } else {
          row(side, display, y + .921, .19 * depth);
          for (let i = 0; i < 5; i++) {
            const t = display + (i - 2) * .495, height = .44 + Math.sin(i * 2 + s) * .13;
            trim(cream, t, 1.18 + height / 2, .15, .023, height, .026);
            pops[(i + (s > 0 ? 1 : 0)) % 3](side, t, y + 1.18 + height, .19 * depth);
          }
        }
      }
      put(colour, x, y + 2.6, .19, width, .16, .44);
      put(gold, x, y + 2.69, .25, width, .054, .4);
      put(colour, x, y + 3.69, .19, width, .14, .42);
      if (books) return;
      // Striped canvas, slung from the wall just below the fascia.
      const canvas = (g: THREE.BufferGeometry, t: number, colour: number) =>
        cloth.push(dye(side ? g.rotateY(Math.PI / 2).translate(-.08, y, t) : g.translate(t, y, .09), colour));
      for (const s of [-1, 1]) canvas(bar([0, 2.34, 0], [0, 2.43, -1.34], .025), x + s * (half - .35), dark);
      const count = side ? 19 : 21, step = (width - .28) / count;
      for (let j = 0; j < count; j++) {
        const t = x - half + .14 + (j + .5) * step, k = j % 2 ? 0xd6885b : red;
        canvas(box(step, .043, 1.39).rotateX(-.15).translate(0, 2.58, -.67), t, k);
        put(k, t, y + 2.4, 1.34, step, .17, .048);
      }
      put(gold, x, y + 2.31, 1.34, width - .28, .04, .063);
    };
    if (side) {
      front(4.39, .03, 8.61, green);
      front(13, -.365, 8.61, blue, false);
      front(21.61, -.87, 8.61, blue);
      // The projecting bookshop sign reads along Ninth from either direction.
      wood.put(dark, -.99, 3.42, 11.5, 1.6, .065, .075);
      for (const x of [-1.5, -.59]) wood.put(dark, x, 3.22, 11.5, .035, .36, .035);
      wood.put(gold, -1.04, 2.65, 11.5, 1.38, .86, .13);
      const name = art.print(1.32, .8, (g, w, h) => {
        g.fillStyle = '#274662'; g.fillRect(0, 0, w, h);
        letters(g, 'BOOKS', w / 2, .29, .36, '#faf3d5', 1.18);
        letters(g, 'COFFEE', w / 2, .6, .17, '#e7bc6e', 1.06);
      });
      name(Math.PI, -1.04, 2.65, 11.426); name(0, -1.04, 2.65, 11.574);
    } else {
      front(4.59, .55, 9.31, green);
      // The name sits above the corner window so riders can read it looking straight down Ninth.
      put(green, 4.59, 3.66, .16, 8.98, .81, .21);
      put(gold, 4.59, 4.04, .27, 9, .048, .05);
      print(4.38, .74, (g, w, h) => letters(g, "FUZZIWIG'S", w / 2, h / 2, .68, '#fff0c6', w - .04))(false, 2.52, 3.63, .284);
      for (let i = 0; i < 3; i++) pops[i](false, 6.34 + i * .59, 3.66, .284);
      for (const x of [5.45, 8.41]) put(gold, x, 3.66, .27, 1.1, .039, .035);
    }
  }
  const goods = art.mesh();
  const panes = made(glass, 'glass');
  panes.castShadow = false;
  Object.assign(panes.material, { transparent: true, depthWrite: false, opacity: .18, side: THREE.FrontSide });
  const o = group(rooms.mesh(), wood.mesh(), made(cloth, 'paint'), goods, lights(bulbs, 0xffd392), panes);
  o.userData.display = goods.material.emissive;
  return o;
}

export default [{
  name: 'Ninth and Lincoln shops', lat: 40.4866038, lon: -106.835742, look: 37.69, build: shops,
  move(o, _time, night) {
    flood(o, night, 0xffd29c, .28, 5); shine(o, night, 1.4);
    o.userData.display.setRGB(.48 + night * .42, .4 + night * .26, .31 + night * .13);
  },
}] satisfies Landmark[];
