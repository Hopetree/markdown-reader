import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * Copies the single-source manifest into dist/ after every pages build.
 * buildStart registers it as a watch dependency for `npm run dev`.
 */
function copyManifestPlugin(): Plugin {
  return {
    name: 'markdown-reader-copy-manifest',
    apply: 'build',
    buildStart() {
      this.addWatchFile(resolve(root, 'manifest.json'));
    },
    writeBundle() {
      copyFileSync(resolve(root, 'manifest.json'), resolve(root, 'dist', 'manifest.json'));
    },
  };
}

export default defineConfig({
  root,
  publicDir: resolve(root, 'public'),
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: false,
    target: 'chrome116',
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      input: {
        popup: resolve(root, 'popup.html'),
        options: resolve(root, 'options.html'),
        viewer: resolve(root, 'viewer.html'),
        background: resolve(root, 'src/background/service-worker.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  plugins: [copyManifestPlugin()],
});
