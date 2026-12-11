import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const artifacts = join(root, 'artifacts');

function toPosix(path) {
  return path.split(sep).join('/');
}

async function collect(directory, base, files) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collect(fullPath, base, files);
    } else if (entry.isFile()) {
      files[toPosix(relative(base, fullPath))] = await readFile(fullPath);
    }
  }
}

const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) {
  throw new Error(`manifest version is not a plain semver: ${manifest.version}`);
}

try {
  await stat(dist);
} catch {
  throw new Error('dist/ does not exist; run npm run build first.');
}

const files = {};
await collect(dist, dist, files);

const zipName = `markdown-reader-${manifest.version}.zip`;
const zipPath = join(artifacts, zipName);

await rm(artifacts, { recursive: true, force: true });
await mkdir(artifacts, { recursive: true });
await writeFile(zipPath, zipSync(files, { level: 9 }));

const zipSize = (await stat(zipPath)).size;
console.log(
  `Wrote ${zipPath} (${(zipSize / 1024 / 1024).toFixed(2)} MB, ${Object.keys(files).length} files)`,
);
