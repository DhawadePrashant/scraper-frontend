import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API = process.env.API_URL || 'http://localhost:5174';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
    proxy: {
      // The backend runs separately; everything under /api is forwarded to it,
      // including the SSE progress stream (hence ws:false + no buffering).
      '/api': { target: API, changeOrigin: true, ws: false }
    }
  },
  build: { outDir: 'dist', sourcemap: true }
});
