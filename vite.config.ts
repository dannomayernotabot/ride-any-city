import { defineConfig } from 'vite';

// Relative paths, so the build works at any address (GitHub Pages serves it from /ride-any-city/).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
