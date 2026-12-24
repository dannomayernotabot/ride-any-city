// Packs the retaining walls that the City of Seattle has listed (data.seattle.gov, "Retaining Walls") into one small file for the game:
//   node tools/walls.mjs <walls.ndjson> <file to write>
// One wall is [what it is made of, height in centimetres or 0 if nobody wrote it down, then its points as steps of a millionth of a degree].
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const [from, to] = process.argv.slice(2), walls = [];
/** 0 rocks, 1 poured concrete, 2 blocks, 3 timber */
const kind = (m) => (/rock|rubble|gabion|stone/i.test(m) ? 0 : /block|keystone|brick|composite|reinforced earth/i.test(m) ? 2 : /timber|wood|TM lagging/i.test(m) ? 3 : 1);
for (const line of readFileSync(from, 'utf8').split('\n')) {
  if (!line) continue;
  const { attributes: a, geometry: g } = JSON.parse(line), low = a.RETAINWALLMINHT || 0, high = a.RETAINWALLMAXHT || 0, h = Math.round((high ? (low + high * 2) / 3 : 0) * 30.48);
  for (const p of g?.paths ?? []) {
    const out = [kind(a.RETAINWALLMATRL ?? ''), Math.min(h, 1500)];
    let x = 0, y = 0;
    for (const [lon, lat] of p) { const u = Math.round(lon * 1e6), v = Math.round(lat * 1e6); if (u === x && v === y) continue; out.push(v - y, u - x); x = u; y = v; }
    if (out.length > 5) walls.push(out);
  }
}
const head = Buffer.from(JSON.stringify({ walls })), size = Buffer.alloc(4);
size.writeUInt32LE(head.length);
const file = gzipSync(Buffer.concat([size, head]), { level: 9 });
writeFileSync(to, file);
console.log(`${walls.length} walls, ${(file.length / 1024).toFixed(0)} KB`);
