import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // 100% GitHub Pages & static web host ready!
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
  },
});
