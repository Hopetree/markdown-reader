import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { checkDist } from './check-dist.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

const configs = [
  'vite.pages.config.ts',
  'vite.content.config.ts',
  'vite.mermaid.config.ts',
];

// A clean dist/ makes the result reproducible from a fresh checkout.
await rm(dist, { recursive: true, force: true });

for (const config of configs) {
  await build({ configFile: join(root, config), mode: 'production' });
}

await checkDist();
