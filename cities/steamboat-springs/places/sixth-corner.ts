import * as THREE from 'three';
import type { Landmark } from '../../../src/landmarks';
import { box, dye, Facade, flood, group, join, made, prism, rect, rod, type Parts } from '../../../src/landmarks/kit';
import { hash } from '../../../src/shared/geo';

const plain = 0xffffff, pier = 0xf3ece9, buff = 0xcfad84, sand = 0xba9571, dark = 0x292324;

// Small, evenly fired bricks with light mortar. Keep the courses level across the piers and reveals.
function masonry(parts: Parts) {
  const tile = document.createElement('canvas');
  tile.width = 384; tile.height = 360;
  const g = tile.getContext('2d')!;
  g.fillStyle = '#ab907a'; g.fillRect(0, 0, tile.width, tile.height);
  for (let j = 0; j < 20; j++) for (let i = 0; i <= 8; i++) {
    const x = i * 48 - (j % 2) * 24, y = j * 18, shade = Math.round(26 * hash(i % 8, j) - 13);
    g.fillStyle = `rgb(${120 + shade},${65 + shade},${53 + shade})`;
    g.fillRect(x + 1, y + 1, 46, 16);
    g.fillStyle = '#efb48242'; g.fillRect(x + 1, y + 1, 46, 1);
    g.fillStyle = '#39191266'; g.fillRect(x + 1, y + 16, 46, 1);
  }
  const map = new THREE.CanvasTexture(tile);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const wall = join(parts), { position: p, normal: n } = wall.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(2 * p.count), 2);
  for (let i = 0; i < p.count; i++) {
    const u = Math.abs(n.getX(i)) > .8 ? p.getZ(i) : p.getX(i), v = Math.abs(n.getY(i)) > .8 ? p.getZ(i) : p.getY(i);
    uv.setXY(i, u / 1.68, v / 1.56);
  }
  const o = new THREE.Mesh(wall.setAttribute('uv', uv), new THREE.MeshStandardMaterial({
    map, vertexColors: true, roughness: .85, bumpMap: map, bumpScale: -.006, emissiveMap: map, emissive: 0xffe4c3, emissiveIntensity: 0,
  }));
  o.castShadow = o.receiveShadow = o.userData.ownMap = true;
  return o;
}

// One set of letters faces each street.
function letters() {
  const sheet = document.createElement('canvas');
  sheet.width = 512; sheet.height = 256;
  const g = sheet.getContext('2d')!;
  g.font = 'bold 118px Arial, sans-serif'; g.textAlign = 'center';
  g.shadowColor = '#261813'; g.shadowOffsetX = 5; g.shadowOffsetY = 7; g.shadowBlur = 3;
  g.fillStyle = '#fffaf0';
  g.fillText('ALPEN', 256, 112); g.fillText('GLOW', 256, 228);
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.PlaneGeometry(2.8, 1.4);
  const o = new THREE.Mesh(join([face.clone().rotateY(Math.PI).translate(-2.1, 8.82, -.602),
    face.rotateY(Math.PI / 2).translate(.602, 8.82, 2.1)]),
    new THREE.MeshLambertMaterial({ map, emissiveMap: map, transparent: true, depthWrite: false }));
  o.userData.ownMap = true;
  return o;
}

function corner() {
  const brick: Parts = [], stone: Parts = [], iron: Parts = [], rooms = new Facade();
  // Reuse one set of normals for all the square-cut pieces until made() joins them.
  const cube = box(1, 1, 1).toNonIndexed();
  function block(parts: Parts, colour: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const p = cube.attributes.position.clone();
    for (let i = 0; i < p.count; i++) p.setXYZ(i, x + w * p.getX(i), y + h * p.getY(i), z + d * p.getZ(i));
    parts.push(dye(new THREE.BufferGeometry().setAttribute('position', p).setAttribute('normal', cube.attributes.normal), colour));
  }
  // Distances out from the corner along Lincoln (-x) and down Sixth (+z).
  // The book keeps the shops and the flat roof. Its datum is 1.25 m below the corner.
  for (const side of [false, true]) {
    const end = side ? 34.24 : 26.2;
    const put = (parts: Parts, colour: number, u: number, y: number, out: number, w: number, h: number, d: number) =>
      side ? block(parts, colour, out, y, u, d, h, w) : block(parts, colour, -u, y, -out, w, h, d);
    const band = (parts: Parts, colour: number, a: number, b: number, low: number, high: number, out: number, back = -.09) =>
      put(parts, colour, (a + b) / 2, (low + high) / 2, (out + back) / 2, b - a, high - low, out - back);
    // One room per group of lights. Dark transoms and stiles stand forward of the glass.
    const window = (u: number, w: number, n: number, y: number, h: number, out: number, seed: number, top = false) => {
      // Hide the glass wall's floor slab behind the sill and lintel.
      const z = out - .19, floor = h / .68;
      rooms.ring(side ? rect(.1, w, z - .05, u) : rect(w, .1, -u, .05 - z), y - floor * .22, y + floor * .78,
        { style: 'glass', colour: 0x2a3037, bay: w, floor, above: true, seed, skip: side ? [0, 2, 3] : [1, 2, 3] });
      for (let i = 0; i <= n; i++) {
        const x = u + w * (i / n - .5);
        put(iron, dark, x, y + h / 2, z + .045, .078, h, .105);
        if (top && i && i < n) put(stone, sand, x, y + h / 2, z + .11, .13, h, .16);
      }
      for (const t of [.035, h - .035, h * (top ? .5 : .73)]) put(iron, dark, u, y + t, z + .038, w, .065, .09);
      put(stone, sand, u, y - .055, out - .06, w + .18, .11, .34);
      if (!top) {
        put(stone, sand, u, y + h + .086, out - .085, w + .22, .17, .29);
        put(stone, buff, u, y + h + .17, out + .01, w + .32, .045, .17);
      }
    };
    // The band over the signs follows the steps down Sixth. A level course ties the two faces together.
    const steps = side ? [0, 6.85, 13.72, 20.59, 27.46, end] : [0, end];
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1] || -.58, b = steps[i], y = side ? [4.37, 3.76, 3.64, 3.16, 2.62][i - 1] : 4.52;
      band(stone, sand, a, b, y, y + .15, .42);
      band(brick, plain, a, b, y + .15, 5.33, .36);
    }
    // Shallow brick jambs between the shops, clear of the doors and display glass.
    for (const x of side ? steps.slice(1) : [4.77, 11.92, 19.08, end]) {
      const u = x === end ? x - .18 : x;
      const foot = side ? .17 - x * .06 : .22;
      band(brick, pier, u - .18, u + .18, foot - .4, 4.62, .13);
      band(stone, sand, u - .2, u + .2, foot - .42, foot + .31, .15);
    }
    band(stone, buff, -.52, end, 4.99, 5.08, .45);
    // The two middle bays on Lincoln rise to low peaks with a stone key at each ridge.
    const bays = side ? [0, 4.74, 9.04, 15.25, 21.53, 26.05, end] : [0, 4.74, 9.04, 13.63, 18.19, end];
    for (let i = 1; i < bays.length; i++) {
      const a = bays[i - 1], b = bays[i], mid = (a + b) / 2, width = b - a;
      const high = i === 1, peak = !side && (i === 3 || i === 4), pair = peak || width > 5;
      const out = high ? .57 : .36, left = high ? -.57 : a, cap = peak ? 8.85 : 8.51;
      const n = pair ? 2 : 1, w = peak ? 1.27 : width > 7 ? 2.82 : pair ? 1.56 : width - 1.48;
      const y = side && pair ? 5.54 : 5.33, h = 7.38 - y;
      let edge = left;
      if (high) band(brick, plain, left, b, 4.51, y, out);
      else if (y > 5.33) band(brick, plain, left, b, 5.33, y, out);
      for (let j = 0; j < n; j++) {
        const u = mid + (j - (n - 1) / 2) * (w + (peak ? .42 : .58));
        band(brick, plain, edge, u - w / 2, y, 7.38, out);
        const seed = (side ? [.2, .33, .46, .61, .72, .86] : [.13, .25, .39, .52, .69])[i - 1];
        window(u, w, w > 2 ? 4 : 2, y, h, out, seed + j * .08);
        edge = u + w / 2;
      }
      band(brick, plain, edge, b, y, 7.38, out);
      band(brick, plain, left, b, 7.38, high ? 9.76 : cap, out, -.32);
      band(stone, sand, left, b, 7.83, 7.93, out + .06);
      if (!high) band(stone, sand, a, b, cap, cap + .18, .42, -.38);
      if (peak) {
        const half = width / 2 - .38, slope = Math.atan(.94 / half);
        brick.push(prism(rect(half * 2, .63, -mid, -.04), cap, cap + .94, plain, rect(.02, .63, -mid, -.04)));
        for (const s of [-1, 1]) stone.push(dye(box(Math.hypot(half, .94) + .12, .17, .79)
          .rotateZ(-s * slope).translate(-mid + s * half / 2, cap + .55, -.04), buff));
        put(stone, sand, mid, cap + .35, .38, .35, .96, .12);
      }
      const x = b === end ? b - .4 : b, top = high ? 9.76 : cap + .47;
      band(brick, pier, x - .4, x + .4, 4.55, top, out + .115, -.33);
      band(stone, buff, x - .44, x + .44, 4.49, 5.11, out + .17);
      put(stone, sand, x, 4.8, out + .185, .21, .21, .055);
      if (!high) band(stone, sand, x - .43, x + .43, top - .29, top + .05, out + .16, -.37);
    }

    // Turn the sill and the band at the foot of the tower over the corner post.
    band(stone, buff, -.56, 5.17, 4.39, 4.55, .59);
    band(stone, buff, -.54, 5.17, 4.99, 5.08, .62);
    put(stone, sand, -.07, 4.8, .705, .21, .21, .055);
    if (!side) {
      band(brick, pier, -.14, .41, -.28, 4.24, .14, -.41);
      band(stone, sand, -.16, .43, -.32, .53, .16, -.43);
      band(stone, sand, -.36, .55, 4.21, 4.41, .36, -.55);
      band(stone, buff, -.69, .51, 4.48, 5.1, .69, -.51);
      band(brick, pier, -.68, .51, 5.1, 9.76, .68, -.51);
      band(stone, sand, -.69, .51, 9.76, 10.97, .69, -.51);
    }
    // Clerestory and square reliefs over the name.
    band(stone, sand, 3.69, 5.15, 9.76, 10.97, .69, -5.13);
    window(2.1, 3.18, 4, 9.76, 1.21, .58, side ? .64 : .17, true);
    for (const u of [-.06, 4.42]) put(stone, buff, u, 10.32, .698, .47, .47, .08);
    for (let i = 0; i < 5; i++) put(stone, buff, .25 + i * .99, 11.4, .705, .28, .28, .1);

    // Paired terrace doors under steel hoods. The brick shafts divide the decks.
    const face = side ? -2.62 : -4.13, far = side ? 24.72 : 13.82, count = side ? 4 : 2, span = (far - 5.1) / count;
    for (let i = 0; i < count; i++) {
      const x = 5.1 + i * span, mid = x + span / 2, hood = side && (i === 0 || i === 2);
      const w = hood ? 2.32 : 1.84, y = hood ? 7.78 : 8.61;
      band(brick, plain, x, mid - w / 2, 7.46, 11.56, face, face - .44);
      band(brick, plain, mid + w / 2, x + span, 7.46, 11.56, face, face - .44);
      band(brick, plain, mid - w / 2, mid + w / 2, 7.46, y, face, face - .44);
      band(brick, plain, mid - w / 2, mid + w / 2, 10.74, 11.56, face, face - .44);
      window(mid, w, hood ? 3 : 2, y, 10.74 - y, face, .19 * (i + 1) + (side ? .06 : 0));
      if (hood) {
        put(iron, dark, mid, 10.99, face + .57, 3.57, .14, 1.24);
        for (const s of [-1, 1]) {
          put(iron, dark, mid + s * 1.36, 10.68, face + .09, .09, .56, .21);
          iron.push(dye(box(.86, .08, .09).rotateZ(.55).translate(face + .46, 10.7, mid + s * 1.36), dark));
        }
      }
      if (i % 2 === 0) {
        band(brick, pier, x - .75, x + .75, 7.44, 11.92, face + .84, face - .72);
        band(stone, buff, x - .8, x + .8, 11.85, 12.14, face + .9, face - .78);
      }
    }
  }

  // A flared cornice wraps the bay. The rest of the third floor sits back behind open terraces.
  const crown = (w: number) => rect(w, w, -2.23, 2.23);
  block(brick, plain, -2.38, 9.22, 2.38, 5.34, 3.55, 5.34);
  stone.push(prism(crown(5.84), 10.97, 11.7, sand), prism(crown(5.99), 11.7, 11.78, buff),
    prism(crown(5.89), 11.78, 12.1, sand, crown(6.34)), prism(crown(6.45), 12.1, 12.28, buff));
  const suite = rect(11.2, 20.59, -8.22, 14.425);
  rooms.ring(suite, 7.42, 11.56, { style: 'brick', colour: 0x885044, floor: 4.14, bay: 3.5, above: true, skip: [0, 1] });
  block(stone, sand, -8.22, 11.66, 14.425, 11.46, .22, 20.87);
  // Coping and two vent stacks just visible above the setback from Fifth.
  for (const x of [-13.74, -2.7]) block(iron, dark, x, 11.84, 14.43, .16, .16, 20.64);
  for (const z of [4.21, 24.65]) block(iron, dark, -8.22, 11.84, z, 11, .16, .16);
  for (const z of [18.6, 19.34]) {
    iron.push(dye(rod(.078, .078, .92, -5.84, 11.76, z), 0xb7b8b9), dye(rod(.135, .1, .09, -5.84, 12.65, z), 0x878988));
  }
  const sign = letters(), wall = masonry(brick);
  const o = group(rooms.mesh(), wall, made(stone, 'stone'), made(iron, 'paint'), sign);
  o.userData.wall = wall.material;
  o.userData.ink = sign.material.emissive;
  // The tiled map rounds the corner a little towards Lincoln.
  for (const m of o.children) m.position.set(.02, 0, -.16);
  return o;
}

export default [{
  name: 'Alpen Glow corner', lat: 40.4848196, lon: -106.8327298, look: 37.37, build: corner,
  move(o, _time, night) {
    flood(o, night, 0xffe4c3, .17, 8);
    o.userData.wall.emissiveIntensity = night * .1;
    o.userData.ink.setScalar(.53 + night * .79);
  },
}] satisfies Landmark[];
