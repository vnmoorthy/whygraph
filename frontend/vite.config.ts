import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The WhyGraph API (FastAPI + Cognee) listens on 127.0.0.1:8787.
// Both the dev server and `vite preview` proxy /api there, so the browser
// only ever talks to one origin and no CORS setup is needed on stage.
const API_TARGET = process.env.WHYGRAPH_API ?? 'http://127.0.0.1:8787';
const proxy = {
  '/api': { target: API_TARGET, changeOrigin: true },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true, host: '127.0.0.1', proxy },
  preview: { port: 4173, host: '127.0.0.1', proxy },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
});
