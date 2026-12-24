import { defineConfig } from 'vitest/config';

// Relative paths, so the build works at any address (GitHub Pages serves it from /ride-any-city/).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  // A busy computer needs longer than five seconds for the tests that build a piece of a city.
  test: { testTimeout: 30000 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
