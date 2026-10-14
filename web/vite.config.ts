import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { ServerResponse } from 'node:http';
import { cpSync, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Kuvitus (avatarit, korttigrafiikka) on hakemistossa ../assets ja tarjoillaan polkuina
// /avatars/<id>.svg ja /cards/<variantti>/<kortti>.svg (devissä middleware, buildissa kopiointi).
const assetsDir = resolve(dirname(fileURLToPath(import.meta.url)), '../assets');
const assetPlugin = () => ({
  name: 'korttipeli-assets',
  configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: ServerResponse, next: () => void) => void) => void } }) {
    server.middlewares.use((req, res, next) => {
      const url = (req.url ?? '').split('?')[0];
      if (/^\/(avatars|cards)\/[\w./-]+\.svg$/.test(url)) {
        const file = normalize(join(assetsDir, url));
        if (file.startsWith(assetsDir) && existsSync(file) && statSync(file).isFile()) {
          res.setHeader('content-type', 'image/svg+xml');
          res.end(readFileSync(file));
          return;
        }
      }
      next();
    });
  },
  writeBundle(options: { dir?: string }) {
    const out = options.dir ?? resolve('dist');
    for (const d of ['avatars', 'cards']) {
      if (existsSync(join(assetsDir, d))) {
        cpSync(join(assetsDir, d), join(out, d), { recursive: true, filter: (src) => !src.endsWith('.mjs') });
      }
    }
  },
});

// Dev-proxy palvelimelle (oletusportti 8080, ks. server/README.md). Ohitus: KORTTIPELI_SERVER=http://host:port
const target = process.env.KORTTIPELI_SERVER ?? 'http://localhost:8080';

export default defineConfig({
  plugins: [react(), assetPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target, rewrite: (p) => p.replace(/^\/api/, '') },
      '/ws': { target, ws: true },
    },
  },
});
