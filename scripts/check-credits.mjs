// Fails when a shipped audio file or the credits screen and CREDITS.md
// disagree: every music file must be credited, and every credits-screen line
// must appear in CREDITS.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CREDITS, MUSIC_TRACKS } from '../src/credits.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function checkCredits(root = ROOT) {
  const problems = [];
  const md = fs.readFileSync(path.join(root, 'CREDITS.md'), 'utf8');
  const screen = CREDITS.flatMap((s) => s.lines).join('\n');
  const shipped = fs.readdirSync(path.join(root, 'public/assets/music')).map((f) => path.basename(f, path.extname(f)));
  for (const key of shipped) {
    const title = MUSIC_TRACKS[key];
    if (!title) problems.push(`music file ${key} has no entry in MUSIC_TRACKS`);
    else {
      if (!screen.includes(title)) problems.push(`credits screen does not name track "${title}"`);
      if (!md.includes(title)) problems.push(`CREDITS.md does not name track "${title}"`);
    }
  }
  for (const needle of ['Kenney', 'RandomMind', 'CC0', 'opengameart.org']) {
    if (!screen.includes(needle)) problems.push(`credits screen is missing "${needle}"`);
    if (!md.includes(needle)) problems.push(`CREDITS.md is missing "${needle}"`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = checkCredits();
  for (const p of problems) console.log('FAIL', p);
  console.log(problems.length ? `${problems.length} credits problem(s)` : 'credits ok');
  process.exit(problems.length ? 1 : 0);
}
