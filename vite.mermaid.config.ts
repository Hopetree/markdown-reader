import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * Mermaid is bundled as one ES module so the content script can lazy-load it
 * with a single dynamic import. All of Mermaid's internal chunks are inlined.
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
    lib: {
      entry: resolve(root, 'src/renderer/mermaid-entry.ts'),
      formats: ['es'],
      fileName: () => 'mermaid.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
  resolve: {
    alias: {
      'elkjs/lib/elk.bundled.js': resolve(root, 'src/renderer/shims/elkjs.ts'),
    },
  },
});
