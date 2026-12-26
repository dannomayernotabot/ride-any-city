// Check every entry before writing any squares, including the copies near an edge.
import { mx, my } from './shape.mjs';
import { entry } from '../book-rules.mjs';

export function book(files, [south, west, north, east], size) {
  const inTown = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] >= south && p[0] <= north && p[1] >= west && p[1] <= east;
  const squares = new Map(), seen = new Map();
  let count = 0, signs = 0, where;
  function check(ok, why) { if (!ok) throw new Error(`${where}: ${why}`); }
  function once(k) {
    // A pair of matching signs on one shop is fine. A second entry for them is not.
    check(!seen.has(k) || seen.get(k) === where, `duplicate of ${seen.get(k)}`);
    seen.set(k, where);
  }
  for (const [file, list] of files) {
    where = file;
    check(Array.isArray(list), 'expected a list');
    for (const [i, e] of list.entries()) {
      where = `${file} #${i + 1} ${e?.name ?? ''}`;
      const { face, signs: boards } = entry(e, inTown, check), { at, name } = e;
      if (Object.keys(face).length) once('wall ' + at);
      for (const s of boards) {
        once([at, s.shape, s.text || s.thing || name, s.street].join('|').toLowerCase());
        signs++;
      }
      // The square that draws the house can be next door. Keep the same margin as the street survey.
      const x = mx(at[1]), y = my(at[0]), pad = 40 / size;
      for (let a = Math.floor(x - pad); a <= x + pad; a++) for (let b = Math.floor(y - pad); b <= y + pad; b++) {
        const key = `s-book-${a}-${b}.json`;
        if (!squares.has(key)) squares.set(key, []);
        squares.get(key).push({ at, ...face, ...(boards.length && { name, signs: boards }) });
      }
      count++;
    }
  }
  console.log(`${count} entries, ${signs} signs, ${squares.size} squares`);
  for (const [key, list] of squares) squares.set(key, JSON.stringify(list));
  return squares;
}
