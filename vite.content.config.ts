import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * The content script is a classic IIFE: MV3 content scripts cannot be ES
 * modules. Mermaid is not imported here; it is loaded on demand from the
 * separately built `mermaid.js` (see vite.mermaid.config.ts).
 */
export default defineConfig({
  root,
  publicDir: false,
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: false,
    target: 'chrome116',
    sourcemap: false,
    minify: 'esbuild',
    cssCodeSplit: false,
    lib: {
      entry: resolve(root, 'src/content/index.ts'),
      name: 'MarkdownReaderContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        extend: true,
        assetFileNames: (assetInfo) => {
          const names = assetInfo.names ?? [];
          return names.some((name) => name.endsWith('.css'))
            ? 'content.css'
            : 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
  resolve: {
    alias: {
      'elkjs/lib/elk.bundled.js': resolve(root, 'src/renderer/shims/elkjs.ts'),
    },
  },
});
