import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = 'http://localhost:4040';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Inlined data: URIs would be blocked by the server's Content-Security-Policy.
  build: { outDir: '../dist/web', emptyOutDir: true, assetsInlineLimit: 0 },
  // Keeping the original Host header lets the server's origin checks pass in development.
  server: {
    proxy: {
      '/api': { target: server, changeOrigin: false },
      '/hook': { target: server, changeOrigin: false },
    },
  },
});
