import { defineConfig } from 'vite';

export default defineConfig({
  // The fault engine lives outside web/, so Vite needs permission to read it.
  server: { fs: { allow: ['..'] }, host: true },
  build: { outDir: 'dist', target: 'es2020' },
});
