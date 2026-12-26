import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { LAYER_SIZE, LAYERS, LAYERS_FILE } from '../src/components/world/render/layers';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

const layers = await Promise.all(
  LAYERS.map((path) =>
    sharp(PUBLIC + path, { ignoreIcc: true })
      .toColourspace('srgb')
      .ensureAlpha()
      .resize(LAYER_SIZE, LAYER_SIZE, { fit: 'fill', kernel: 'nearest' })
      .flip()
      .raw()
      .toBuffer()
  )
);

const file = PUBLIC + LAYERS_FILE;
await mkdir(dirname(file), { recursive: true });
const { size } = await sharp(Buffer.concat(layers), { raw: { width: LAYER_SIZE, height: LAYER_SIZE * LAYERS.length, channels: 4 } })
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toFile(file);
console.log(`${LAYERS_FILE}: ${LAYERS.length} layers, ${(size / 1024).toFixed(1)} KB`);
