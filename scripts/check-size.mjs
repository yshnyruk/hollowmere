// The brief: a static folder, under 3 MB with Phaser, needing no server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIMIT_BYTES = 3 * 1024 * 1024;

export function dirSize(dir) {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}

// Absolute paths ("/assets/..") break when the game is hosted under a sub-path
// or opened from a folder, so the entry page must use relative ones.
export function absolutePaths(html) {
  return [...html.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map((m) => m[1]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  const size = dirSize(dist);
  const abs = absolutePaths(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'));
  console.log(`dist is ${(size / 1024 / 1024).toFixed(2)} MB (limit 3 MB)`);
  if (abs.length) console.log('FAIL absolute paths in index.html:', abs.join(', '));
  process.exit(size < LIMIT_BYTES && !abs.length ? 0 : 1);
}
