// The words a book of fronts may use, for tools/seattle/book.mjs and cities/*/book.json.
const walls = ['brick', 'painted brick', 'stone', 'terracotta', 'concrete', 'stucco', 'glass', 'metal', 'wood', 'shingle', 'panels'];
const windows = ['punched', 'piers', 'ribbon', 'arched', 'loft', 'bay', 'curtain', 'none'], tops = ['cornice', 'parapet', 'gable', 'flat', 'mansard'];
const shapes = ['blade', 'hanging', 'marquee', 'band', 'letters', 'awning', 'painted', 'roof', 'round', 'window', 'pole', 'figure'], lights = ['none', 'lit', 'neon', 'bulbs', 'spots'];
const text = (s) => typeof s === 'string' && !!s.trim(), color = (s) => text(s) && /^#[0-9a-f]{6}$/i.test(s);
const size = (n) => Number.isFinite(n) && n > 0, finish = { wall: walls, color };
const sign = { text: (s) => typeof s === 'string', shape: shapes, board: color, ink: color, light: lights, w: size, h: size, up: (n) => Number.isFinite(n) && n >= 0, street: text, thing: text };
const front = { ...finish, trim: color, floors: (n) => Number.isInteger(n) && n > 0 && n < 256, height: size,
  year: (n) => Number.isInteger(n) && n > 0 && n <= new Date().getUTCFullYear(),
  row: (n) => Number.isFinite(n) && n >= 0 && n < 360, windows, top: tops };

function fields(o, spec, check) {
  check(o && typeof o === 'object' && !Array.isArray(o), 'expected an object');
  for (const [k, v] of Object.entries(o)) {
    check(Object.hasOwn(spec, k), `unknown field ${k}. Use ${Object.keys(spec).join(', ')}`);
    const words = Array.isArray(spec[k]);
    check(words ? spec[k].includes(v) : spec[k](v), `bad ${k}: ${JSON.stringify(v)}${words ? `. Use ${spec[k].join(', ')}` : ''}`);
  }
  return true;
}
/** Checks one entry. at: whether a position is allowed. check(ok, why) says what to do about a mistake. */
export function entry(e, at, check) {
  const material = g => fields(g, finish, check);
  fields(e, { at, name: text, address: text, source: text, sure: (n) => Number.isFinite(n) && n >= 0.6 && n <= 1, ...front, ground: material, raised: material, signs: Array.isArray }, check);
  for (const k of ['at', 'source', 'sure']) check(k in e, `missing ${k}`);
  const { at: _at, source, sure, address, name, signs = [], ...face } = e;
  check(Object.keys(face).length || signs.length, 'no front or signs');
  for (const s of signs) { fields(s, sign, check); check(s.shape, 'missing sign shape'); }
  return { face, signs };
}
