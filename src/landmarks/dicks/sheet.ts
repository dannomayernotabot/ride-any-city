import * as THREE from 'three';
import { outlines } from './letters';

export type Cell = [number,number,number,number];
const cell = (x: number,y: number,w: number,h: number): Cell => [x/2048,y/1024,w/2048,h/1024];
export const SHEET = {
  broadway: cell(4,4,1112,248), deluxe: cell(1124,4,552,248), next: cell(1684,4,360,156),
  stripes: cell(4,260,648,340), drive: cell(660,260,648,340), lake: cell(1316,260,728,340),
  hamburgers: cell(4,608,1024,248), clock: cell(1036,608,248,248), picture: cell(1292,608,384,248), shakes: cell(1684,608,360,202),
  menu: [cell(4,864,329,156),cell(341,864,329,156),cell(678,864,329,156)],
};
let map: THREE.Texture | undefined;
export function sheet() {
  if (map) return map;
  const canvas = document.createElement('canvas'); canvas.width = 2048; canvas.height = 1024;
  const g = canvas.getContext('2d')!, ink = '#23262e', cream = '#f0e6d2', red = '#a00d05', brown = '#50291d', rust = '#b23824', paper = '#fff6da';
  g.lineCap = g.lineJoin = 'round';
  const face = ([u,v,w,h]: Cell, colour: string) => {
    g.setTransform(1,0,0,1,u*2048,v*1024);
    g.fillStyle = colour; g.fillRect(-4,-4,2048*w+8,1024*h+8);
  };
  const heavy = '900 100px "Arial Black", Impact, sans-serif';
  function word(text: string, colour: string, x: number, y: number, w: number, h: number, font = heavy, lean = 0) {
    g.save(); g.font = font; g.fillStyle = colour;
    const m = g.measureText(text);
    g.translate(x,y+h); g.transform(1,0,-lean,1,0,0); g.scale(w/m.width,h/(m.actualBoundingBoxAscent || 72));
    g.fillText(text,0,0); g.restore();
  }
  // The sun and the film wash a sign out, so its colours are mixed a little deeper here than they look on the photos.
  const name = (x: number, y: number, w: number, h: number, rim: number) => {
    const rings = outlines(3), high = Math.max(...rings.flat().map(p => p[1]));
    g.save(); g.translate(x,y+h); g.scale(w,-h/high);
    g.beginPath();
    for (const p of rings) {
      g.moveTo(...p[0]); for (const q of p.slice(1)) g.lineTo(...q);
      g.closePath();
    }
    if (rim) { g.strokeStyle = cream; g.lineWidth = rim; g.stroke(); }
    g.fillStyle = ink; g.fill(); g.restore();
  };
  face(SHEET.broadway,red); name(99,36,460,176,.025);
  word('DRIVE-IN',cream,577,43,465,89); word('RESTAURANT',cream,578,150,435,56);
  face(SHEET.deluxe,'#a81706');
  word("D I C K ’ S",ink,166,14,220,38);
  word('DELUXE',cream,98,68,356,96,'900 100px Rockwell, Georgia, serif');
  word('1/4 LB. 100% BEEF',ink,112,181,328,49);
  face(SHEET.stripes,'#e8ab1c');
  for (const i of [1,2,3]) { g.fillStyle = i === 2 ? paper : '#dc4414'; g.fillRect(i*130,-4,130,348); }
  name(37,69,588,203,0);
  face(SHEET.drive,'#fffdf2'); word('DRIVE-IN',brown,47,76,554,91); word('RESTAURANT',brown,39,193,550,66,heavy,.28);
  face(SHEET.lake,'#d93c0c'); name(55,70,635,205,.032);
  face(SHEET.hamburgers,'#fffbea'); word('H A M B U R G E R S',rust,72,31,880,99);
  // A little connected hand for the promise under the block letters.
  g.save(); g.translate(261,216); g.transform(1.18,0,-.32,1,0,0); g.strokeStyle = ink; g.lineWidth = 5;
  const letters: Record<string,[number,string]> = {
    I:[26,'M0 -54 Q22 -64 30 -57 M16 -57 L12 0 M0 1 Q19 -5 26 0'],
    n:[32,'M0 0 L4 -31 L3 -8 Q29 -55 25 -14 Q21 9 35 -5'],
    s:[23,'M-2 0 L14 -32 Q8 -23 18 -11 C29 4 0 6 4 -6 L27 -4'],
    t:[20,'M-4 -1 Q12 -15 12 -52 L7 -11 Q5 9 23 -6 M-3 -30 L21 -34'],
    a:[33,'M25 -25 C14 -46 -9 -9 5 -2 Q17 3 25 -30 L23 -9 Q22 6 36 -6'],
    S:[43,'M38 -42 C53 -69 0 -61 8 -37 C13 -24 51 -24 34 -5 Q17 9 1 -8'],
    e:[29,'M0 -4 C33 -21 24 -39 12 -29 C-6 -11 7 15 33 -7'],
    r:[25,'M-2 -3 L5 -31 L5 -7 Q16 -43 26 -26'],
    v:[30,'M0 -28 L7 -2 Q27 -12 24 -30 Q18 -15 32 -20'],
    i:[15,'M0 -2 L6 -29 L4 -8 Q5 3 19 -6 M7 -44 L8 -46'],
    c:[27,'M22 -22 C26 -46 -4 -24 4 -5 Q12 6 30 -6'],
  };
  for (const ch of 'Instant Service') {
    if (ch === ' ') { g.translate(27,0); continue; }
    const [w,path] = letters[ch];
    if (typeof Path2D !== 'undefined') g.stroke(new Path2D(path));
    g.translate(w,0);
  }
  g.restore();
  face(SHEET.next,paper); word('NEXT WINDOW',rust,24,23,312,49); word('PLEASE',ink,81,91,198,42);
  face(SHEET.shakes,rust); word('SHAKES',paper,26,43,287,84,heavy,.22);
  g.fillStyle = cream; g.fillRect(48,152,264,6);
  face(SHEET.clock,'#fff9ec'); g.save(); g.translate(124,124); g.fillStyle = ink;
  for (let i = 0; i < 60; i++) { g.fillRect(i%5 ? -1 : -3,-114,i%5 ? 2 : 6,i%5 ? 7 : 19); g.rotate(Math.PI/30); }
  g.strokeStyle = ink; g.lineWidth = 9; g.beginPath(); g.moveTo(-53,-34); g.lineTo(0,0); g.lineTo(71,-48); g.stroke();
  g.fillStyle = red; g.fillRect(-5,-5,10,10); g.restore();
  face(SHEET.picture,'#71a7b8'); g.fillStyle = '#e7d4ab'; g.beginPath(); g.arc(268,95,49,0,Math.PI*2); g.fill();
  for (const [i,k] of ['#94765e','#664437'].entries()) {
    g.fillStyle = k; g.beginPath(); g.moveTo(-4,252); g.lineTo(-4,84+i*83); g.quadraticCurveTo(207,210+i*22,388,98+i*48); g.lineTo(388,252); g.fill();
  }
  SHEET.menu.forEach((c,i) => {
    face(c,paper); g.strokeStyle = brown; g.lineWidth = 3; g.beginPath(); g.roundRect(5,5,319,146,14); g.stroke();
    g.fillStyle = '#db5822'; g.beginPath(); g.roundRect(17,16,295,42,9); g.fill();
    word(['HAMBURGER','SPECIAL','SHAKES'][i],paper,50,24,229,26);
    word(['CHEESEBURGER','DELUXE','CONES'][i],brown,33,72,263,27);
    word(['FRIES','FRIES','ROOT BEER FLOAT'][i],rust,44,112,241,22);
  });
  map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true;
  return map;
}
