import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const rawTag = process.argv[2] ?? process.env.GITHUB_REF_NAME ?? '';
const tag = rawTag.replace(/^refs\/tags\//, '');

if (tag === '') {
  console.error('Usage: npm run version:check -- v0.1.0 (or set GITHUB_REF_NAME)');
  process.exit(1);
}

const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
const expected = `v${manifest.version}`;

if (tag !== expected) {
  console.error(
    `Tag/version mismatch: tag is "${tag}", manifest.json version is "${manifest.version}" (expected tag "${expected}").`,
  );
  process.exit(1);
}

console.log(`OK: tag ${tag} matches manifest version ${manifest.version}.`);
