import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(fullPath)));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function toPosix(path) {
  return path.split(sep).join('/');
}

function collectManifestReferences(manifest) {
  const refs = new Set([
    'manifest.json',
    'background.js',
    'content.js',
    'content.css',
    'mermaid.js',
    'popup.html',
    'options.html',
    'viewer.html',
  ]);

  for (const size of [16, 32, 48, 128]) {
    refs.add(`icons/icon-${size}.png`);
  }

  const add = (value) => {
    if (typeof value === 'string' && value !== '') {
      refs.add(value.replace(/^\//, ''));
    }
  };

  add(manifest.background?.service_worker);
  add(manifest.action?.default_popup);
  add(manifest.options_ui?.page);

  for (const value of Object.values(manifest.icons ?? {})) add(value);
  for (const value of Object.values(manifest.action?.default_icon ?? {})) add(value);

  for (const script of manifest.content_scripts ?? []) {
    for (const value of script.js ?? []) add(value);
    for (const value of script.css ?? []) add(value);
  }

  for (const resource of manifest.web_accessible_resources ?? []) {
    for (const value of resource.resources ?? []) {
      if (!value.includes('*')) add(value);
    }
  }

  return refs;
}

/**
 * Verifies the built extension without a browser:
 * required files, HTML references, inline scripts, remote resources,
 * forbidden dynamic code, CSP and source maps.
 */
export async function checkDist() {
  const errors = [];

  let manifest;
  try {
    manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
  } catch (error) {
    throw new Error(`Could not read manifest.json: ${error.message}`);
  }

  let files;
  try {
    files = await listFiles(dist);
  } catch {
    throw new Error('dist/ does not exist; run npm run build first.');
  }

  const relativeFiles = new Set(files.map((file) => toPosix(relative(dist, file))));

  for (const required of collectManifestReferences(manifest)) {
    if (!relativeFiles.has(required)) {
      errors.push(`missing required file: ${required}`);
    }
  }

  for (const html of [...relativeFiles].filter((file) => file.endsWith('.html'))) {
    const text = await readFile(join(dist, html), 'utf8');

    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(text)) {
      errors.push(`${html}: inline <script> found (blocked by extension CSP)`);
    }

    for (const match of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const reference = match[1];
      if (/^https?:/i.test(reference)) {
        errors.push(`${html}: remote resource ${reference}`);
        continue;
      }
      if (/^(?:data:|mailto:|#)/i.test(reference)) {
        continue;
      }
      const clean = reference.replace(/^\//, '').split('?')[0].split('#')[0];
      if (clean !== '' && !relativeFiles.has(clean)) {
        errors.push(`${html}: missing referenced asset ${reference}`);
      }
    }
  }

  for (const file of files.filter((entry) => entry.endsWith('.js'))) {
    const text = await readFile(file, 'utf8');
    const name = toPosix(relative(dist, file));
    if (/\beval\s*\(/.test(text)) {
      errors.push(`${name}: contains eval(`);
    }
    if (/\bnew\s+Function\s*\(/.test(text)) {
      errors.push(`${name}: contains new Function(`);
    }
  }

  const csp = manifest.content_security_policy?.extension_pages ?? '';
  if (/unsafe-eval|unsafe-inline/i.test(csp)) {
    errors.push('manifest CSP allows unsafe-eval or unsafe-inline');
  }
  if (!/script-src 'self'/.test(csp)) {
    errors.push("manifest CSP must restrict script-src to 'self'");
  }

  if ([...relativeFiles].some((file) => file.endsWith('.map'))) {
    errors.push('source maps found in dist');
  }
  if ([...relativeFiles].some((file) => file.startsWith('node_modules/'))) {
    errors.push('node_modules found in dist');
  }

  const sizes = await Promise.all(
    files.map(async (file) => ({
      file: toPosix(relative(dist, file)),
      size: (await stat(file)).size,
    })),
  );
  const total = sizes.reduce((sum, entry) => sum + entry.size, 0);

  if (errors.length > 0) {
    throw new Error(`dist validation failed:\n- ${errors.join('\n- ')}`);
  }

  console.log(`dist OK: ${files.length} files, ${(total / 1024 / 1024).toFixed(2)} MB`);
  for (const entry of sizes.sort((a, b) => b.size - a.size).slice(0, 8)) {
    console.log(`  ${(entry.size / 1024).toFixed(1).padStart(8)} KB  ${entry.file}`);
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkDist().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
