import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// HS_SHARE=1 builds the single-file share variant (docs/08): old-browser target,
// everything inlined as data URIs, fixed file names, one chunk.
const share = process.env.HS_SHARE === '1';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { host: '127.0.0.1', port: 5280, strictPort: true },
  // Only scan the real entry: dist-share/ also holds an index.html with an inlined bundle.
  optimizeDeps: { entries: ['index.html'] },
  preview: { host: '127.0.0.1', port: 5281, strictPort: true },
  build: share
    ? {
        outDir: 'dist-share',
        target: ['es2019', 'chrome80', 'safari13', 'firefox78', 'edge88'],
        assetsInlineLimit: 100_000_000,
        chunkSizeWarningLimit: 1500,
        cssCodeSplit: false,
        modulePreload: false,
        rollupOptions: {
          output: {
            format: 'iife',
            inlineDynamicImports: true,
            entryFileNames: 'assets/app.js',
            assetFileNames: 'assets/[name][extname]',
          },
        },
      }
    : { outDir: 'dist', chunkSizeWarningLimit: 1200 /* three.js is most of the bundle */ },
});
