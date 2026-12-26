import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiTarget = `http://127.0.0.1:${Number(process.env.OWEWELL_E2E_API_PORT ?? 34200)}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 30001,
    // Keep session actions, API calls and ledger sockets on the app origin.
    proxy: {
      '^/auth/': { target: apiTarget, changeOrigin: true },
      '/api': { target: apiTarget, changeOrigin: true, ws: true },
      // The old prefix, still served, so a stale cached bundle works in dev too.
      '/owewell': { target: apiTarget, changeOrigin: true, ws: true },
    },
  },
});
