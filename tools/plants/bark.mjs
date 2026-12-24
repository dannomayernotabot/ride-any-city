// Puts the barks of all trees, and the moss on them, under each other: one picture of colours, one of slopes (red, green) and heights (blue). Scans by Poly Haven (CC0).
//
//   node tools/plants/bark.mjs <folder of the surfaces> <folder for the png files>
import { picture, png } from './draw.mjs';

const [from, to] = process.argv.slice(2), S = 512;
/** In the order of BARK in src/scene/flora/body.ts, and moss at the end. */
const ALL = ['bark_brown_02', 'japanese_cedar_bark', 'bark_platanus', 'sakura_bark', 'moss_wood'];
const c = Buffer.alloc(S * S * ALL.length * 4, 255), n = Buffer.alloc(c.length, 255);
ALL.forEach((name, l) => {
  const [colour, slope, high] = ['c', 'n', 'd'].map((k) => picture(`${from}/${name}-${k}.jpg`, S).d), o = l * S * S * 4;
  // Heights are used from the lowest to the highest that occur often.
  const row = Array.from({ length: S * S }, (_, i) => high[i * 4]).sort((a, b) => a - b), low = row[Math.floor(row.length * 0.02)], top = row[Math.floor(row.length * 0.98)];
  for (let i = 0; i < S * S * 4; i += 4) {
    for (let k = 0; k < 3; k++) c[o + i + k] = colour[i + k];
    n[o + i] = slope[i]; n[o + i + 1] = slope[i + 1]; n[o + i + 2] = Math.max(0, Math.min(255, Math.round(((high[i] - low) / (top - low || 1)) * 255)));
  }
});
png(`${to}/bark-c.png`, S, S * ALL.length, c); png(`${to}/bark-n.png`, S, S * ALL.length, n);
