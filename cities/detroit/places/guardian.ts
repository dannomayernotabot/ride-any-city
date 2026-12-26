import { Shape } from 'three';
import { arched } from '../../../src/landmarks/famous';
import { box, dye, flood, group, join, lights, made, plate, rod, shine, type Parts } from '../../../src/landmarks/kit';
import { solid } from '../../../src/landmarks/seattle';
import type { Landmark } from '../../../src/landmarks/index';

/** The "Cathedral of Finance" of 1929: orange brick with bands of coloured tile, stepped at the top. */
function guardian() {
  const brick = 0xb4683f, light = 0xc98352, p: Parts = [], glass: Parts = [], warm: Parts = [], tile = [0xd9cda8, 0x2f7f74, 0xc9512f, 0xe0b04a];
  // Little stepped caps over the brick piers, with a diamond of tile facing out.
  const cap = join([dye(box(1.5, 3.4, .48, 0, -.7, 0), brick), dye(box(.88, 1, .42, 0, 1.12, 0), light),
    dye(box(1.43, 1.43, .18).rotateZ(Math.PI / 4).translate(0, -1.18, .26), tile[0]),
    dye(box(.96, .96, .16).rotateZ(Math.PI / 4).translate(0, -1.18, .38), tile[1])]);
  // x runs along the street, 83 metres; the taller end, to the north, is at positive x.
  const block = (x: number, w: number, d: number, y0: number, y1: number) => {
    p.push(dye(box(w, y1 - y0, d, x, (y0 + y1) / 2, 0), brick));
    const n = Math.max(2, Math.round(w / 3.3)), m = Math.max(2, Math.round(d / 3.3)), rows = Math.floor((y1 - y0 - 1) / 3.75);
    // Shallow ribs leave the window reveals visible up Griswold Street.
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) p.push(dye(box(.86, y1 - y0 + .8, .28, x - w / 2 + (i * w) / n, (y0 + y1) / 2 + .4, s * (d / 2 + .1)), light));
    for (let i = 0; i <= m; i++) for (const s of [-1, 1]) p.push(dye(box(0.6, y1 - y0 + 0.8, 0.95, x + (s * w) / 2 + s * 0.22, (y0 + y1) / 2 + 0.4, -d / 2 + (i * d) / m), light));
    // Build one storey of windows and lift copies into place. Thousands of separate boxes stalled the ride.
    const panes: Parts = [];
    for (let i = 0; i < n; i++) {
      const u = x - w / 2 + ((i + .5) * w) / n;
      if (w > 70 && u > 8 && u < 40) continue; // Behind the taller shaft.
      for (const s of [-1, 1]) panes.push(dye(box((w / n) * .56, 2.1, .2, u, 0, s * (d / 2 + .06)), 0x2d3439));
    }
    for (let i = 0; i < m; i++) for (const s of [-1, 1]) panes.push(dye(box(0.2, 2.1, (d / m) * 0.56, x + (s * w) / 2 + s * 0.06, 0, -d / 2 + ((i + 0.5) * d) / m), 0x2d3439));
    // Keep light inside each opening, including where the spacing changes at a setback.
    let seed = 193;
    for (let j = 0; j < rows; j++) {
      const off: Parts = [], on: Parts = [], y = y0 + 2.1 + j * 3.75;
      for (const pane of panes) ((seed = seed * 16807 % 2147483647) < 7e8 ? on : off).push(pane);
      if (off.length) glass.push(join(off).translate(0, y, 0));
      if (on.length) warm.push(join(on).translate(0, y, 0));
    }
    // A crown of tiles.
    tile.forEach((c, i) => p.push(dye(box(w + 1.15, 0.53, d + 1.15, x, y1 - 2.6 + i * 0.62, 0), c)));
    for (const s of [-1, 1]) {
      for (let i = 0; i <= n; i++) p.push(cap.clone().rotateY(s < 0 ? Math.PI : 0).translate(x - w / 2 + i * w / n, y1, s * (d / 2 + .6)));
      for (let i = 1; i < m; i++) p.push(cap.clone().rotateY(s * Math.PI / 2).translate(x + s * (w / 2 + .6), y1, -d / 2 + i * d / m));
    }
  };
  block(0, 83, 25, 9, 88); block(3, 72, 22.5, 88, 104); block(24, 32, 25.4, 9, 122); block(24, 25, 20, 122, 136); block(24, 17, 14.5, 136, 146); block(-28, 18, 20, 88, 117); block(-28, 12, 14, 117, 124);
  p.push(dye(box(84, 9, 26, 0, 4.5, 0), 0x8d6a5c), dye(box(84.6, 0.7, 26.6, 0, 9.1, 0), tile[0]), dye(rod(0.16, 0.06, 26, 24, 146, 0, 6), 0xc7cbcc));
  // The entrance on Griswold Street: a stepped arch filled with tile.
  const stone = 0xdac3a1, portal: Parts = [], metal: Parts = [], bronze = 0xac8752;
  for (let i = 0; i < 4; i++) portal.push(arched(16 - i * 1.7, 19 - i * 1.7, .4, 10 - i, 9 - i * .5, -14.8 + i * .38, [stone, tile[2], tile[1], tile[3]][i]).translate(24, 0, 0));
  glass.push(dye(box(7.2, 11.4, .18, 24, 5.7, -13.35), 0x26343a));
  // Faceted tiles follow the vault. Stagger the stone teeth at its outer lip.
  for (let i = -15; i <= 15; i++) {
    const angle = i*Math.PI/31;
    for (const [r,z,w,c] of [[5.36,-15.07,.48,stone],[4.73,-14.72,.41,tile[3]],[4.22,-14.35,.32,tile[0]]])
      portal.push(dye(box(w, i%2 ? .24 : .43, .19, 0,r,0).rotateZ(angle).translate(24,9,z),c));
  }
  // Stepped window reveals and a band of lozenges link the portal to the corner.
  for (const s of [-1,1]) {
    const x = 24+s*6.41;
    portal.push(dye(box(2.92,3.86,.45,x,1.93,-15),0x95695a),
      dye(box(1.34,7,.4,x,8.2,-15),stone),dye(box(.74,5.5,.42,x,8,-15.1),0xb19b79));
    glass.push(dye(box(1.43,2.6,.13,x,15,-15.08),0x26343a));
    for (let i=0;i<3;i++) portal.push(dye(box(2.1-i*.47,.24,.36,x,16.21+i*.24,-15.14),i===1?tile[1]:stone));
    for (let j=0;j<3;j++) portal.push(dye(box(.68,6-j*.56,.4,24+s*(.88+j*.67),7-j*.28,-13.66),stone));
  }
  for (let i=-4;i<=4;i++) {
    const x = 24+i*1.74;
    portal.push(dye(box(1.19,1.19,.18).rotateZ(Math.PI/4).translate(x,18,-15.09),tile[2]),
      dye(box(.83,.83,.16).rotateZ(Math.PI/4).translate(x,18,-15.2),tile[0]),
      dye(box(.55,.55,.14).rotateZ(Math.PI/4).translate(x,18,-15.3),tile[1]));
  }
  // Three recessed doors with bronze rails, pulls and transom lights.
  for (const x of [21.6,24,26.4]) {
    for (const s of [-1,1]) {
      portal.push(dye(box(.27,8,.36,x+s*1.07,4,-13.63),stone));
      metal.push(dye(box(.11,3.36,.22,x+s*.89,1.68,-13.67),bronze),
        dye(box(.055,2.6,.13,x+s*.036,1.3,-13.72),bronze),
        dye(box(.055,.64,.13,x+s*.16,1.26,-13.88),0xe2c485));
      for (const y of [.99,1.53]) metal.push(dye(box(.06,.06,.25,x+s*.16,y,-13.71),bronze));
      glass.push(dye(box(.81,2.44,.1,x+s*.45,1.3,-13.56),0x415561));
    }
    for (const [y,h] of [[.18,.36],[1.07,.09],[2.6,.16],[3.26,.16]])
      metal.push(dye(box(1.83,h,.16,x,y,-13.73),bronze));
    warm.push(dye(box(1.7,.52,.14,x,2.93,-13.52),0x785332));
  }
  // A burgundy barrel canopy on slim posts, with a dark lining.
  const hood = new Shape();
  hood.moveTo(-4.4,3.45); hood.lineTo(-4.4,3.84);
  hood.quadraticCurveTo(0,8.35,4.4,3.84); hood.lineTo(4.4,3.45); hood.closePath();
  const cloth = plate(hood,5.15,-18.94,0xa33147,16).translate(24,0,0);
  metal.push(dye(box(8.78,.1,5.14,24,3.44,-16.36),0x502634),
    dye(box(8.8,.06,5.2,24,3.4,-16.36),bronze));
  for (const s of [-1,1]) {
    for (const z of [-18.61,-15.35]) metal.push(dye(rod(.062,.052,3.44,24+4.1*s,0,z),bronze));
    for (const x of [-3,-1,1,3]) warm.push(dye(rod(.13,.13,.035,24+x,3.34,-16.5+s*1.12),tile[3]));
  }
  for (let i = -6; i <= 6; i++) if (Math.abs(i * 6.2 - 24) > 9) glass.push(dye(box(4.2, 5.4, 0.3, i * 6.2, 4, -13.1), 0x2a3338));
  // The long glazed hall on the Woodward side, seen below the elevated track.
  const hall = [dye(box(67, 8.2, .36, -2, 4.6, 13.28), 0x416977)];
  for (let i = -12; i <= 12; i++) glass.push(dye(box(.13, 8.3, .24, -2 + i * 2.8, 4.6, 13.5), 0x25333b));
  for (const y of [.55, 3.6, 6.7, 8.65]) glass.push(dye(box(67.4, .2, .29, -2, y, 13.52), 0x24353b));
  for (let j = -2; j <= 2; j++) glass.push(dye(box(.4, 6.5, 2.8, -42, 4, j * 4.4), 0x25343b));
  p.push(dye(box(.6, 1.1, 26, -42, 8.2, 0), tile[1]));
  // Congress Street: the tall grille, stone piers and green diamonds wrap the corner.
  p.push(arched(26, 17, .74, 6.2, 7.6, 42.55, stone).rotateY(Math.PI/2));
  glass.push(dye(box(.16, 10.7, 6.4, 42.1, 5.35, 0), 0x283339));
  for (let j=-3;j<=3;j++) p.push(dye(box(.12, 10, .13, 42.33, 5, j*.84), 0xb29562));
  for (const s of [-1,1]) {
    p.push(dye(box(7, 17, 1, 39, 8.5, s*13.28), stone));
    for (const z of [4.1,7.2,10.3]) {
      p.push(dye(box(.6, 15, 1.45, 43, 7.5, z*s), 0xc9ab86));
      glass.push(dye(box(.18, 9, 1.34, 43, 8, (z+1.53)*s), 0x27333b));
    }
    for (let j=0;j<4;j++) p.push(cap.clone().rotateY(s < 0 ? Math.PI : 0).translate(36.3+j*1.8,17,s*13.91));
  }
  for (let j=-7;j<=7;j++) p.push(cap.clone().rotateY(Math.PI/2).translate(43.18,17,j*1.68));
  return group(made(p, 'brick'), solid(glass, .24, .25), made(hall, 'glass'), lights(warm, 0xffda9f),
    made(portal, 'stone'), solid(metal,.32,.42), made([cloth], 'paint'));
}

export default [
  { name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240, build: guardian,
    move(o, _, night) { flood(o, night, 0xffbe86, .44, 145); shine(o, night, .62); } },
] satisfies Landmark[];
