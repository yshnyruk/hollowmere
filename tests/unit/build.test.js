import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCredits } from '../../scripts/check-credits.mjs';
import { absolutePaths, dirSize, LIMIT_BYTES } from '../../scripts/check-size.mjs';

// Intent: "CREDITS.md and the credits screen name Kenney and each music author with licences".
describe('credits', () => {
  it('CREDITS.md, the credits screen and the shipped music agree', () => {
    expect(checkCredits()).toEqual([]);
  });

  it('flags a shipped track nobody credited', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cred-'));
    fs.mkdirSync(path.join(root, 'public/assets/music'), { recursive: true });
    fs.writeFileSync(path.join(root, 'public/assets/music/mystery.m4a'), 'x');
    fs.copyFileSync(path.join(process.cwd(), 'CREDITS.md'), path.join(root, 'CREDITS.md'));
    expect(checkCredits(root)).toContain('music file mystery has no entry in MUSIC_TRACKS');
  });
});

// Intent: "a static folder needing no server (under 3 MB with Phaser)".
describe('static build rules', () => {
  it('limit is 3 MB', () => { expect(LIMIT_BYTES).toBe(3145728); });

  it('sums nested files', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'size-'));
    fs.mkdirSync(path.join(root, 'a'));
    fs.writeFileSync(path.join(root, 'x'), Buffer.alloc(100));
    fs.writeFileSync(path.join(root, 'a', 'y'), Buffer.alloc(50));
    expect(dirSize(root)).toBe(150);
  });

  it('spots root-absolute asset paths that would break under a sub-path', () => {
    expect(absolutePaths('<script src="/assets/a.js"></script><link href="./b.css">')).toEqual(['/assets/a.js']);
    expect(absolutePaths('<script src="./assets/a.js"></script>')).toEqual([]);
  });
});
