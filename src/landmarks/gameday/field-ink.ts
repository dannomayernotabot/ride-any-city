import * as THREE from 'three';

// All writing of the game day in one picture without colours: letters, digits, the words of the end zones, the lines that run
// around the stands, and a wing. Red is the inside of a letter, green the inside with its rim, so every place can choose its own
// colours, and one small picture stays sharp from the saddle and from the air.
// The wing has four colours: neither, only green, only red, and both.

export const WIDE = 2048, HIGH = 1536;
/** A part of the picture, in its points. */
export interface Spot { x: number; y: number; w: number; h: number }
/** A letter. high: how high a capital is, which is less than its place. */
export interface Glyph extends Spot { high: number }

const FONT = '"Arial Black", "Helvetica Neue", Roboto, Arial, sans-serif', DIGITS = '0123456789&:!-+.', LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const NORTH: Spot = { x: 0, y: 0, w: 1536, h: 224 }, SOUTH: Spot = { x: 0, y: 224, w: 1536, h: 224 };
/** One wing, from the middle to its tip on the right. */ export const WING: Spot = { x: 1536, y: 0, w: 512, h: 448 };
/** A place where nothing is written. */ export const BLANK: Spot = { x: 1000, y: 1522, w: 0, h: 0 };
/** Digits all have the same width, so that a clock stands still. */ export const DIGIT = { x: 0, y: 448, w: 104, h: 128, high: 92 };
/** Lines that run around the stands: which one, and how high. */ export const LINE = { y: 672, h: 64, calm: 0, noise: 1, score: 2, first: 3, good: 4, proud: 5, won: 6, lost: 7, flag: 8, third: 9, hush: 10, ours: 11, kick: 12 };
const RUNS = [['SEAHAWKS', '12', 'SEATTLE', 'LOUD & PROUD', '12'], ['MAKE SOME NOISE', 'LOUDER', 'DEFENSE', '12'], ['TOUCHDOWN', 'SEAHAWKS', 'TOUCHDOWN', '12'], ['FIRST DOWN', 'SEATTLE', 'FIRST DOWN', 'SEAHAWKS'], ['IT IS GOOD', 'SEAHAWKS', 'IT IS GOOD', '12'],
  ['GO SEAHAWKS', '12', 'STAND UP', 'SEATTLE', '12'], ['FINAL', 'SEAHAWKS WIN', 'THANK YOU', '12'], ['FINAL', 'THANK YOU', '12', 'SEATTLE'], ['RAISE THE FLAG', '12', 'RAISE THE FLAG', 'SEATTLE'], ['THIRD DOWN', 'GET LOUD', 'ON YOUR FEET', '12'],
  ['SHHH', 'OFFENSE AT WORK', 'SHHH', '12'], ['OUR BALL', 'SEAHAWKS', 'OUR BALL', '12'], ['KICKOFF', 'HERE WE GO', 'SEATTLE', '12']];

export interface Ink { map: THREE.CanvasTexture; glyph: Map<string, Glyph> }

type Pen = CanvasRenderingContext2D;
const RIM = '#0f0', BOTH = '#ff0', INSIDE = '#f00';

/** A word that fills its place, whatever font there is. rim: how wide the line around it is. */
function word(g: Pen, s: string, { x, y, w, h }: Spot, rim: number) {
  g.font = `900 200px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const m = g.measureText(s), a = m.actualBoundingBoxLeft, wide = a + m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent, high = up + m.actualBoundingBoxDescent, room = rim + 6;
  g.save(); g.translate(x + room, y + room);
  const u = (w - 2 * room) / wide, v = (h - 2 * room) / high;
  // The rim is as wide at the sides as above, although the letters are stretched.
  const path = (style: string, line: number) => { g.save(); g.scale(u, v); g.fillStyle = g.strokeStyle = style; if (line) { g.lineJoin = 'miter'; g.miterLimit = 3; g.lineWidth = (2 * line) / Math.sqrt(u * v); g.strokeText(s, a, up); } g.fillText(s, a, up); g.restore(); };
  path(RIM, rim); path(BOTH, 0); g.restore();
}

/** One half of a pair of wings: six swept feathers under each other, each shorter than the one above, with a slanted end and a bright quill. */
function wing(g: Pen, s: Spot) {
  g.save(); g.beginPath(); g.rect(s.x, s.y, s.w, s.h); g.clip(); g.translate(s.x, s.y); g.lineJoin = 'miter'; g.miterLimit = 4;
  for (let i = 5; i >= 0; i--) {
    const x = 20 + 9 * i, y = 118 + 52 * i, u = 492 - 58 * i - 5 * i * i, v = 26 + 63 * i, thick = 52 - 2 * i, mx = x + (u - x) * 0.52, my = y - 6 + 3 * i, blade = new Path2D();
    blade.moveTo(x, y); blade.quadraticCurveTo(mx, my, u, v); blade.lineTo(u - 46 + 3 * i, v + thick + 4); blade.quadraticCurveTo(mx - 12, my + thick + 8, x + 8, y + thick); blade.closePath();
    g.strokeStyle = RIM; g.lineWidth = 17; g.stroke(blade); g.fillStyle = BOTH; g.fill(blade);
    g.strokeStyle = INSIDE; g.lineWidth = 7; g.beginPath(); g.moveTo(x + 34, y + thick * 0.5 - 1); g.quadraticCurveTo(mx, my + thick * 0.56, u - 62 + 4 * i, v + thick * 0.62); g.stroke();
  }
  g.restore();
}

/** Draws the picture, a piece at a time. small: at half the size. */
export function* ink(small: boolean): Generator<void, Ink> {
  const k = small ? 0.5 : 1, canvas = document.createElement('canvas'); canvas.width = WIDE * k; canvas.height = HIGH * k;
  const g = canvas.getContext('2d')!, glyph = new Map<string, Glyph>(); g.scale(k, k); g.fillStyle = '#000'; g.fillRect(0, 0, WIDE, HIGH);
  word(g, 'SEAHAWKS', NORTH, 9); yield; word(g, 'SEATTLE', SOUTH, 9); yield; wing(g, WING); yield;
  g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.miterLimit = 3;
  const put = (s: string, x: number, y: number, rim: number) => { g.strokeStyle = g.fillStyle = RIM; g.lineWidth = rim * 2; g.strokeText(s, x, y); g.fillStyle = BOTH; g.fillText(s, x, y); };
  // Each letter keeps to its own place, with its rim.
  const own = (s: string, spot: Glyph, y: number, wide: number, rim: number) => { g.save(); g.beginPath(); g.rect(spot.x, spot.y, spot.w, spot.h); g.clip(); g.translate(spot.x + spot.w / 2, y); g.scale(Math.min(1, (spot.w - 2 * rim - 4) / wide), 1); put(s, 0, 0, rim); g.restore(); glyph.set(s, spot); };
  const size = (px: number) => { g.font = `900 ${px}px ${FONT}`; g.textAlign = 'center'; return (px * DIGIT.high) / g.measureText('H').actualBoundingBoxAscent; };
  g.font = `900 ${size(100)}px ${FONT}`;
  [...DIGITS].forEach((s, i) => { const w = '&-+'.includes(s) ? 116 : i < 10 ? DIGIT.w : 60, x = i < 10 ? i * DIGIT.w : 1040 + [...DIGITS].slice(10, i).reduce((a, q) => a + ('&-+'.includes(q) ? 120 : 64), 0); own(s, { ...DIGIT, x, w }, DIGIT.y + 110, g.measureText(s).width, 7); });
  yield;
  const px = size(100) * 0.62; g.font = `900 ${px}px ${FONT}`; const all = [...LETTERS].reduce((a, s) => a + g.measureText(s).width + 14, 0), fit = Math.min(1, (WIDE - 8) / all); let x = 2;
  for (const s of LETTERS) { const w = (g.measureText(s).width + 14) * fit; own(s, { x: x + 2, y: 578, w: w - 4, h: 92, high: 57 }, 653, g.measureText(s).width, 5); x += w; }
  glyph.set(' ', { ...BLANK, w: 30, h: 92, high: 57 });
  yield;
  for (const [i, run] of RUNS.entries()) {
    const y = LINE.y + i * LINE.h; g.font = `900 ${px * 0.78}px ${FONT}`; g.textAlign = 'left';
    const wide = run.map((s) => g.measureText(s).width), gap = (WIDE - wide.reduce((a, b) => a + b, 0)) / run.length; let u = gap; // the line begins and ends between a mark and a word, so that it can go on without a seam
    run.forEach((s, j) => { put(s, u, y + 54, 4); g.save(); g.translate(u - gap / 2, y + 32); g.fillStyle = BOTH; for (const q of [-1, 0, 1]) { g.beginPath(); g.moveTo(q * 17 - 12, 16); g.lineTo(q * 17 + 2, -16); g.lineTo(q * 17 + 12, -16); g.lineTo(q * 17 - 2, 16); g.fill(); } g.restore(); u += wide[j] + gap; });
    yield;
  }
  const map = new THREE.CanvasTexture(canvas); map.format = THREE.RGFormat; map.flipY = false; map.anisotropy = 16; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true;
  // The card has it then, and the page needs it no more.
  map.onUpdate = () => { map.onUpdate = null; canvas.width = canvas.height = 1; };
  return { map, glyph };
}

/** Reads the picture. x: inside, y: inside and rim. gx, gy: how far the place in the picture moves from one point of the screen to the next. */
export const INK = /* glsl */ `
uniform sampler2D uInk;
vec2 inkAt(vec2 uv, vec2 gx, vec2 gy) {
  vec2 a = textureGrad(uInk, uv, gx * .75, gy * .75).rg, s = vec2(${WIDE}., ${HIGH}.); float f = max(length(gx * s), length(gy * s));
  return clamp((a - .5) * clamp(1.1 / f, 1., 7.) + .5, 0., 1.); // seen from close by, a soft edge gets sharp again
}`;
