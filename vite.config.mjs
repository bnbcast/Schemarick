import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages project site subpath is the production default (CM D1); override with VITE_BASE=/ for root deploys.
  base: process.env.VITE_BASE || '/Schemarick/',
  plugins: [react()],
  // logic.js / data.js at repo root are the tested pure core (UMD); imported as side effects.
  server: { port: 5173 },
  build: {
    chunkSizeWarningLimit: 250,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/scheduler')) return 'react';
          if (/(^|\/)((data|logic)\.js)$/.test(id)) return 'catalog';
          if (/(^|\/)hardware-art\.js$/.test(id)) return 'hardware-art';
        }
      }
    }
  }
});
