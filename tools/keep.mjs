// node tools/keep.mjs <build> <kept before> <kept from now on> [now]
// Somebody may still be riding in an older version, which fetches its map and its places on the way. So the files of
// earlier versions stay beside the new ones until three days after they were replaced. Nothing is deleted here:
// what is too old is not copied into the new folder.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const [, , build, before, after, at] = process.argv, now = Number(at) || Date.now(), DAYS = 3 * 86400e3;
/** Name of each file and since when no version uses it any more. 0: the last one does. */
const was = existsSync(`${before}/files.json`) ? JSON.parse(readFileSync(`${before}/files.json`, 'utf8')) : {};
const mine = readdirSync(`${build}/assets`), files = Object.fromEntries(mine.map((f) => [f, 0]));
mkdirSync(`${after}/assets`, { recursive: true });
for (const f of mine) cpSync(`${build}/assets/${f}`, `${after}/assets/${f}`);
for (const [f, since] of Object.entries(was)) {
  if (f in files || now - (since || now) > DAYS || !existsSync(`${before}/assets/${f}`)) continue;
  files[f] = since || now;
  for (const to of [after, build]) cpSync(`${before}/assets/${f}`, `${to}/assets/${f}`);
}
writeFileSync(`${after}/files.json`, JSON.stringify(files));
console.log(`${mine.length} files in this version, ${Object.keys(files).length - mine.length} of earlier ones beside them`);
