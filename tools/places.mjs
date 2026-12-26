// Writes src/landmarks/places/index.ts: what the map must know about every place in that folder, so that a ride can
// begin before any of them is fetched. Run it after a model has been added, moved or given another outline: node tools/places.mjs
import { readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const dir = 'src/landmarks/places/', files = readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'index.ts').sort().map((f) => `./${f.slice(0, -3)}`);
// Some files look at the window while they are read.
globalThis.matchMedia ??= () => ({ matches: false });
// Only to read the files, nobody can open it.
const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { modelsOf, planOf } = await vite.ssrLoadModule('/src/landmarks/index.ts'), out = [];
  for (const f of files) {
    const plans = modelsOf(await vite.ssrLoadModule(`/${dir}${f}.ts`)).map(planOf);
    if (!plans.length) throw new Error(`${f} exports no array of landmarks.`);
    for (const p of plans) if (!p.name || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || JSON.stringify(p).includes('null')) throw new Error(`Check the name, place and outlines of ${p.name} in ${f}.`);
    out.push(`  { load: () => import('${f}'), marks: [\n${plans.map((p) => `    ${JSON.stringify(p)},\n`).join('')}  ] },\n`);
    console.log(`${f}: ${plans.map((p) => p.name).join(', ')}`);
  }
  writeFileSync(`${dir}index.ts`, `// Written by tools/places.mjs. Do not change it by hand.\nimport type { Source } from '..';\nexport { default as stops } from '../../assets/seattle/stops.json';\n\nexport const PLACES: Source[] = [\n${out.join('')}];\n`);
} finally { await vite.close(); }
