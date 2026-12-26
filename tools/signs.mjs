import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const from = process.argv[2];
if (!from) throw Error('Usage: node tools/signs.mjs /path/to/sheetmetalsigns');
const fonts = join(from, 'fonts'), to = 'src/signs', file = 'public/licenses.txt';
cpSync(join(from, 'dist'), to, { recursive: true });
mkdirSync(`${to}/fonts`, { recursive: true });
let terms = '\nSTREET NAME SIGNS\nsheetmetalsigns\n' + readFileSync(join(from, 'LICENSE'), 'utf8');
for (const name of readdirSync(fonts).sort()) {
  const path = join(fonts, name);
  if (name.endsWith('-OFL.txt')) terms += `\n${name.slice(0, -8).toUpperCase()}\n` + readFileSync(path, 'utf8');
  // The game's variable Overpass includes weight 600.
  if (name.endsWith('.woff2') && !name.startsWith('overpass-')) copyFileSync(path, `${to}/fonts/${name}`);
}
const text = readFileSync(file, 'utf8');
writeFileSync(file, text.replace(/\n(?:STREET NAME SIGNS\n[^]*?)?CITY GUIDES\n/, () => `${terms.trimEnd()}\n\nCITY GUIDES\n`));
