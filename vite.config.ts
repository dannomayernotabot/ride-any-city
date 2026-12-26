import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { init, parse } from 'es-module-lexer';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { originAt, tileAt } from './src/shared/geo.ts';

// Leave source URLs, credits and column names out of both startup bundles.
function coverage() {
  return readdirSync('cities').sort().flatMap(slug => {
    const path = join('cities', slug, 'data.json'), dir = join('public', slug);
    if (!existsSync(path)) return [];
    const { area, lanes, pistes } = JSON.parse(readFileSync(path, 'utf8')), roads = lanes?.area ?? area;
    // Include the extra squares where a front straddles the edge of the survey.
    const index = join(dir, 's-index.json'), names: string[] = existsSync(index) ? JSON.parse(readFileSync(index, 'utf8')) : [];
    const xs = names.map(s => +s.split('-')[1]), ys = names.map(s => +s.split('-')[2]);
    const survey = names.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null;
    const corner = tileAt(originAt(roads[2], roads[1]), 0, 0);
    const map = lanes && existsSync(join(dir, 'lanes.bin')) ? [...corner, ...tileAt(originAt(roads[0], roads[3]), 0, 0), ...(lanes.corner ?? corner)] : null;
    const snow = pistes && existsSync(join(dir, 'pistes.bin')) ? pistes.area ?? area : undefined;
    return survey || map || snow ? [{ slug, survey, lanes: map, snow }] : [];
  });
}

// Keep the credits with each city. Serve the same public licences in development and on Pages.
function licenses() {
  let text = readFileSync('public/licenses.txt', 'utf8');
  for (const dir of readdirSync('cities', { withFileTypes: true })) {
    const path = join('cities', dir.name, 'NOTES.md');
    if (!dir.isDirectory() || !existsSync(path)) continue;
    const sources = readFileSync(path, 'utf8').split(/^## Sources\s*$/m)[1]?.split(/^## /m)[0].trim();
    if (sources) text += `\n${dir.name.toUpperCase()}\n${sources}\n`;
  }
  // The code and the font of others that end up in the build, each with its own terms.
  for (const name of ['three', 'earcut', 'pbf', '@mapbox/vector-tile', '@mapbox/point-geometry', '@fontsource-variable/overpass']) {
    const dir = join('node_modules', name), file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
    if (!file) throw new Error(`No licence file: ${name}`);
    text += `\n${name.toUpperCase()}\n${readFileSync(join(dir, file), 'utf8').trim()}\n`;
  }
  return text;
}

// At this stage even glob imports have a concrete chunk URL, and the
// ordinary import still lets Vite preload the same dependencies in parallel.
function lazy(): Plugin {
  return {
    name: 'retry-imports',
    apply: 'build',
    async renderChunk(code, chunk) {
      if (!chunk.dynamicImports.length) return;
      await init;
      for (const { d, s, e, ss, se } of parse(code)[0].toReversed()) {
        if (d < 0) continue;
        const path = code.slice(s, e);
        if (!/^['"`][.][/][^'"`]+[.]js['"`]$/.test(path)) continue;
        code = code.slice(0, ss) + `__load(${path},()=>${code.slice(ss, se)})` + code.slice(se);
      }
      return readFileSync('tools/imports.mjs', 'utf8') + code;
    },
  };
}

// Relative paths, so the build works at any address (GitHub Pages serves it from /jetpack-city/).
export default defineConfig({
  base: './',
  define: { __CITY_DATA__: JSON.stringify(coverage()) },
  worker: { format: 'es', plugins: () => [lazy()] },
  // A busy computer needs longer than five seconds for the tests that build a piece of a city.
  test: { testTimeout: 30000 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'src/first.ts'] } },
  plugins: [lazy(), {
    name: 'early-map',
    // Both scripts download together. The small one can start the workers before Three.js arrives.
    transformIndexHtml(_, { bundle }) {
      if (!bundle) return;
      for (const entry of Object.values(bundle)) if (entry.type === 'chunk' && entry.facadeModuleId?.endsWith('/src/first.ts')) {
        return [{ tag: 'script', attrs: { type: 'module', crossorigin: true, src: './' + entry.fileName }, injectTo: 'head-prepend' }];
      }
    },
  }, {
    name: 'city-credits',
    configureServer(server) {
      server.middlewares.use('/licenses.txt', (_, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(licenses());
      });
    },
    writeBundle({ dir }) { if (dir) writeFileSync(join(dir, 'licenses.txt'), licenses()); },
  }],
});
