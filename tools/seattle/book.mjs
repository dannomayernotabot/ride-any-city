// node tools/seattle/book.mjs. Check the whole book before replacing any of the squares.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mx, my, SIZE } from './shape.mjs';
import { indexOfSquares } from './pack.mjs';

const IN = fileURLToPath(new URL('book/', import.meta.url)), OUT = fileURLToPath(new URL('../../public/seattle/', import.meta.url));
const walls = ['brick', 'painted brick', 'stone', 'terracotta', 'concrete', 'stucco', 'glass', 'metal', 'wood', 'shingle', 'panels'];
const windows = ['punched', 'ribbon', 'arched', 'loft', 'bay', 'curtain', 'none'], tops = ['cornice', 'parapet', 'gable', 'flat', 'mansard'];
const shapes = ['blade', 'hanging', 'marquee', 'band', 'letters', 'awning', 'painted', 'roof', 'round', 'window', 'pole', 'figure'], lights = ['none', 'lit', 'neon', 'bulbs', 'spots'];
const text = (s) => typeof s === 'string' && !!s.trim(), color = (s) => text(s) && /^#[0-9a-f]{6}$/i.test(s);
const size = (n) => Number.isFinite(n) && n > 0, finish = { wall: walls, color };
const sign = { text: (s) => typeof s === 'string', shape: shapes, board: color, ink: color, light: lights, w: size, h: size, up: (n) => Number.isFinite(n) && n >= 0, street: text, thing: text };
const front = { ...finish, trim: color, floors: (n) => Number.isInteger(n) && n > 0 && n < 256, windows, top: tops };
const inTown = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] >= 47.45 && p[0] <= 47.76 && p[1] >= -122.47 && p[1] <= -122.2;
const squares = new Map(), seen = new Map();
let count = 0, signs = 0, where;
function check(ok, why) { if (!ok) throw new Error(`${where}: ${why}`); }
function fields(o, spec) {
  check(o && typeof o === 'object' && !Array.isArray(o), 'expected an object');
  for (const [k, v] of Object.entries(o)) {
    check(Object.hasOwn(spec, k), `unknown field ${k}`);
    check(Array.isArray(spec[k]) ? spec[k].includes(v) : spec[k](v), `bad ${k}: ${JSON.stringify(v)}`);
  }
  return true;
}
function once(k) {
  // A pair of matching signs on one shop is fine. A second entry for them is not.
  check(!seen.has(k) || seen.get(k) === where, `duplicate of ${seen.get(k)}`);
  seen.set(k, where);
}
for (const file of fs.readdirSync(IN).sort().filter((f) => /-(walls|signs)\.json$/.test(f))) {
  where = file;
  const list = JSON.parse(fs.readFileSync(IN + file, 'utf8'));
  check(Array.isArray(list), 'expected a list');
  for (const [i, e] of list.entries()) {
    where = `${file} #${i + 1} ${e?.name ?? ''}`;
    fields(e, { at: inTown, name: text, address: text, source: text, sure: (n) => Number.isFinite(n) && n >= 0.6 && n <= 1, ...front, ground: (g) => fields(g, finish), signs: Array.isArray });
    for (const k of ['at', 'source', 'sure']) check(k in e, `missing ${k}`);
    const { at, source, sure, address, name, signs: boards, ...face } = e;
    check(Object.keys(face).length || boards?.length, 'no front or signs');
    if (Object.keys(face).length) once('wall ' + at);
    for (const s of boards ?? []) {
      fields(s, sign);
      check(s.shape, 'missing sign shape');
      once([at, s.shape, s.text || s.thing || name, s.street].join('|').toLowerCase());
      signs++;
    }
    // The square that draws the house can be next door. Keep the same margin as the street survey.
    const x = mx(at[1]), y = my(at[0]), pad = 40 / SIZE;
    for (let a = Math.floor(x - pad); a <= x + pad; a++) for (let b = Math.floor(y - pad); b <= y + pad; b++) {
      const key = `s-book-${a}-${b}.json`;
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push({ at, ...face, ...(boards?.length && { name, signs: boards }) });
    }
    count++;
  }
}
for (const [key, list] of squares) fs.writeFileSync(OUT + key, JSON.stringify(list));
for (const f of fs.readdirSync(OUT)) if (/^s-book-\d+-\d+\.json$/.test(f) && !squares.has(f)) fs.unlinkSync(OUT + f);
indexOfSquares(OUT);
console.log(`${count} entries, ${signs} signs, ${squares.size} squares`);
