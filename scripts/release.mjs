import { execFileSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const artifacts = join(root, 'artifacts');
const tag = process.env.GITHUB_REF_NAME ?? '';

if (tag === '') {
  console.error('GITHUB_REF_NAME is not set; the release script only runs on a tag in CI.');
  process.exit(1);
}

const zips = (await readdir(artifacts)).filter((name) => name.endsWith('.zip'));
if (zips.length !== 1) {
  console.error(`Expected exactly one zip in artifacts/, found ${zips.length}.`);
  process.exit(1);
}

const zipPath = join(artifacts, zips[0]);
execFileSync(
  'gh',
  ['release', 'create', tag, zipPath, '--title', tag, '--generate-notes'],
  { stdio: 'inherit', env: process.env },
);
