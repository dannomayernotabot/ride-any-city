import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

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

// Relative paths, so the build works at any address (GitHub Pages serves it from /ride-any-city/).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  // A busy computer needs longer than five seconds for the tests that build a piece of a city.
  test: { testTimeout: 30000 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'src/first.ts'] } },
  plugins: [{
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
