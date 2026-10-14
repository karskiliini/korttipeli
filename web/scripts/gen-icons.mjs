// Generoi PWA-ikonit (web/public/icons/*.png) pata-motiivista. Vaatii macOS:n qlmanage + sips.
// Käyttö: node web/scripts/gen-icons.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
// Täysleveä huopa-tausta (maskable-yhteensopiva: motiivi turva-alueella), kultareunainen pata.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<rect width="512" height="512" fill="#1F6B3A"/>
<rect x="96" y="96" width="320" height="320" rx="40" fill="#F7F3E8" stroke="#E0B23A" stroke-width="12"/>
<path d="M256 140 C300 190 372 222 372 288 C372 330 338 352 306 352 C286 352 270 342 262 330 C264 360 274 380 292 392 L220 392 C238 380 248 360 250 330 C242 342 226 352 206 352 C174 352 140 330 140 288 C140 222 212 190 256 140 Z" fill="#1E1B18"/>
</svg>`;

const tmp = mkdtempSync(join(tmpdir(), 'icons-'));
try {
  const src = join(tmp, 'icon.svg');
  writeFileSync(src, svg);
  execFileSync('qlmanage', ['-t', '-s', '512', '-o', tmp, src], { stdio: 'ignore' });
  const big = join(tmp, 'icon.svg.png');
  copyFileSync(big, join(out, 'icon-512.png'));
  for (const [name, size] of [['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
    execFileSync('sips', ['-z', String(size), String(size), big, '--out', join(out, name)], { stdio: 'ignore' });
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
