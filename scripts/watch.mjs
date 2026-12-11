import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

const configs = [
  'vite.pages.config.ts',
  'vite.content.config.ts',
  'vite.mermaid.config.ts',
];

await rm(dist, { recursive: true, force: true });

const watchers = [];
for (const config of configs) {
  const watcher = await build({
    configFile: join(root, config),
    mode: 'development',
    build: { watch: {} },
  });
  watchers.push(watcher);
}

console.log('Watching extension sources. Reload the extension in chrome://extensions after changes.');

async function close() {
  await Promise.all(
    watchers.map(async (watcher) => {
      if (watcher && typeof watcher.close === 'function') {
        await watcher.close();
      }
    }),
  );
  process.exit(0);
}

process.on('SIGINT', () => {
  void close();
});
process.on('SIGTERM', () => {
  void close();
});
