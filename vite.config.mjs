import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Default to '/' for root deploys (AI Studio); override with VITE_BASE=/Schemarick/ for GitHub Pages subpath.
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  // src/core/{logic,data}.js are the tested pure core (UMD); imported as side effects.
  server: { host: '0.0.0.0', port: 3000, allowedHosts: true },
  build: {
    chunkSizeWarningLimit: 250,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/scheduler')) return 'react';
          if (/(^|\/)((data|logic)\.(?:js|ts))$/.test(id)) return 'catalog';
          if (/(^|\/)hardware-art\.(?:js|ts)$/.test(id)) return 'hardware-art';
        }
      }
    }
  }
});
