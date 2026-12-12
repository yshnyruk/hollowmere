import { describe, it, expect } from 'vitest';
import { createState } from '../../src/game/rules.js';
import { saveGame, loadGame, clearSave, hasSave, deserialize, SAVE_KEY } from '../../src/game/save.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; }, data };
}

// Intent: "autosave with Continue".
describe('save and continue', () => {
  const mid = () => {
    const s = createState();
    Object.assign(s, { level: 3, xp: 61, hp: 5, gold: 73, potions: 2, shield: true, map: 'woods', x: 212, y: 148, hasHammer: true });
    s.quests = { slimes: 'done', hammer: 'active' };
    s.questBase = { hammer: { slime: 5, bat: 0, spider: 0 } };
    s.kills = { slime: 7, bat: 2, spider: 1 };
    return s;
  };

  it('round-trips a mid-game state exactly', () => {
    const store = memoryStorage();
    expect(saveGame(mid(), store)).toBe(true);
    expect(loadGame(store)).toEqual(mid());
  });

  it('has no save until one is written, and clearing removes it', () => {
    const store = memoryStorage();
    expect(hasSave(store)).toBe(false);
    saveGame(createState(), store);
    expect(hasSave(store)).toBe(true);
    clearSave(store);
    expect(hasSave(store)).toBe(false);
  });

  it('rejects broken or foreign data instead of loading it', () => {
    expect(deserialize('{not json')).toBeNull();
    expect(deserialize('null')).toBeNull();
    expect(deserialize(JSON.stringify({ ...createState(), version: 2 }))).toBeNull();
    expect(deserialize(JSON.stringify({ ...createState(), gold: 'lots' }))).toBeNull();
    expect(deserialize(JSON.stringify({ ...createState(), level: 9 }))).toBeNull();
    expect(loadGame(memoryStorage({ [SAVE_KEY]: '{broken' }))).toBeNull();
  });

  it('fills fields a smaller old save lacks, so a newer build can still continue', () => {
    const old = { version: 1, level: 2, xp: 25, hp: 8, gold: 12, potions: 0, swordTier: 0 };
    const s = deserialize(JSON.stringify(old));
    expect(s.level).toBe(2);
    expect(s.kills).toEqual({ slime: 0, bat: 0, spider: 0 });
    expect(s.map).toBe('village');
  });

  it('survives storage that throws (private mode)', () => {
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
    expect(saveGame(createState(), broken)).toBe(false);
    expect(loadGame(broken)).toBeNull();
  });
});
