import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const sizes = [16, 32, 48, 128];

// Vector source: rounded blue tile with the Markdown "M↓" mark drawn as paths,
// so no font is required at raster time.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#0969da"/>
  <path d="M24 88V40h10l14 18 14-18h10v48H62V58L48 76 34 58v30z" fill="#ffffff"/>
  <path d="M86 40h10v34h12L91 94 74 74h12z" fill="#ffffff"/>
</svg>`;

await mkdir(join(root, 'public', 'icons'), { recursive: true });

for (const size of sizes) {
  const output = join(root, 'public', 'icons', `icon-${size}.png`);
  await sharp(Buffer.from(svg))
    .resize(size, size, { fit: 'contain' })
    .png({ compressionLevel: 9 })
    .toFile(output);
  console.log(`wrote ${output}`);
}
