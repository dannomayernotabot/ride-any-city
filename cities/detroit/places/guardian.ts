import { arched } from '../../../src/landmarks/famous';
import { box, dye, flood, group, join, lights, made, rod, shine, type Parts } from '../../../src/landmarks/kit';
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
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) p.push(dye(box(0.95, y1 - y0 + 0.8, 0.6, x - w / 2 + (i * w) / n, (y0 + y1) / 2 + 0.4, (s * d) / 2 + s * 0.22), light));
    for (let i = 0; i <= m; i++) for (const s of [-1, 1]) p.push(dye(box(0.6, y1 - y0 + 0.8, 0.95, x + (s * w) / 2 + s * 0.22, (y0 + y1) / 2 + 0.4, -d / 2 + (i * d) / m), light));
    // Build one storey of windows and lift copies into place. Thousands of separate boxes stalled the ride.
    const panes: Parts = [];
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) panes.push(dye(box((w / n) * 0.56, 2.1, 0.2, x - w / 2 + ((i + 0.5) * w) / n, 0, (s * d) / 2 + s * 0.06), 0x2d3439));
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
  for (let i = 0; i < 4; i++) p.push(arched(15 - i * 1.7, 19 - i * 1.7, 0.7, 9.6 - i * 1.1, 9 - i * 0.5, -13.9 + i * 0.35, [light, tile[1], tile[0], tile[2]][i]).translate(24, 0, 0));
  glass.push(dye(box(6.6, 11.4, 0.3, 24, 5.7, -13.1), 0x26343a));
  for (let i = -6; i <= 6; i++) if (Math.abs(i * 6.2 - 24) > 9) glass.push(dye(box(4.2, 5.4, 0.3, i * 6.2, 4, -13.1), 0x2a3338));
  // The long glazed hall on the Woodward side, seen below the elevated track.
  const hall = [dye(box(67, 8.2, .36, -2, 4.6, 13.28), 0x416977)];
  for (let i = -12; i <= 12; i++) glass.push(dye(box(.13, 8.3, .24, -2 + i * 2.8, 4.6, 13.5), 0x25333b));
  for (const y of [.55, 3.6, 6.7, 8.65]) glass.push(dye(box(67.4, .2, .29, -2, y, 13.52), 0x24353b));
  for (const s of [-1, 1]) {
    for (let j = -2; j <= 2; j++) glass.push(dye(box(.4, 6.5, 2.8, s * 42, 4, j * 4.4), 0x25343b));
    p.push(dye(box(.6, 1.1, 26, s * 42, 8.2, 0), tile[1]));
  }
  return group(made(p, 'brick'), solid(glass, .24, .25), made(hall, 'glass'), lights(warm, 0xffda9f));
}

export default [
  { name: 'Guardian Building', lat: 42.32956, lon: -83.046094, clear: 26, look: 240, build: guardian,
    move(o, _, night) { flood(o, night, 0xffbe86, .58, 145); shine(o, night, .62); } },
] satisfies Landmark[];
