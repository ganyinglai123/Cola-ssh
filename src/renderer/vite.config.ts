import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), {
    name: 'cola-content-security-policy',
    apply: 'build',
    transformIndexHtml: html => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; frame-src 'none'; base-uri 'none'; form-action 'none'">`),
  }],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '..'),
      '@shared': path.resolve(import.meta.dirname, '../shared'),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  base: './',
  build: {
    outDir: path.resolve(import.meta.dirname, '../../dist/renderer'),
    emptyOutDir: true,
  },
  optimizeDeps: {
    exclude: ['crypto'],
  },
});