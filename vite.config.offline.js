import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, basename, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const texDir = join(root, 'public', 'textures');
const mime = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
const textures = {};

function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(file);
    } else {
      const ext = extname(entry.name).toLowerCase();
      if (mime[ext]) {
        textures[basename(entry.name)] =
          `data:${mime[ext]};base64,${readFileSync(file).toString('base64')}`;
      }
    }
  }
}

walk(texDir);

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [viteSingleFile()],
  define: {
    __OFFLINE_TEXTURES__: JSON.stringify(textures),
  },
  build: {
    outDir: 'dist-offline',
    assetsInlineLimit: 100000000,
    rollupOptions: {
      input: resolve(root, 'index.html'),
    },
  },
});
