import { describe, it, expect } from 'vitest';
import { createState, acceptQuest, recordKill, completeQuest } from '../../src/game/rules.js';
import { talk, questLog } from '../../src/game/dialogue.js';

// Intent: Elder Maren, Hob the blacksmith, a shop and two more villagers (brief).
describe('villagers', () => {
  it('Elder Maren offers the first quest to a newcomer', () => {
    const t = talk(createState(), 'maren');
    expect(t.name).toBe('Elder Maren');
    expect(t.offer).toBe('slimes');
    expect(t.lines.length).toBeGreaterThan(1);
  });

  it('Maren reports progress, then takes the hand-in, then offers the Warlock quest', () => {
    const s = createState();
    acceptQuest(s, 'slimes');
    for (let i = 0; i < 2; i++) recordKill(s, 'slime');
    expect(talk(s, 'maren')).toMatchObject({ lines: [expect.stringContaining('2 of 5')] });
    expect(talk(s, 'maren').offer).toBeUndefined();
    for (let i = 0; i < 3; i++) recordKill(s, 'slime');
    expect(talk(s, 'maren').complete).toBe('slimes');
    completeQuest(s, 'slimes');
    expect(talk(s, 'maren').offer).toBe('warlock');
  });

  it('Hob asks for the hammer and takes it back when the hero carries it', () => {
    const s = createState();
    expect(talk(s, 'hob').offer).toBe('hammer');
    acceptQuest(s, 'hammer');
    expect(talk(s, 'hob').complete).toBeUndefined();
    s.hasHammer = true;
    expect(talk(s, 'hob').complete).toBe('hammer');
  });

  it('Wren opens the shop', () => {
    expect(talk(createState(), 'wren').shop).toBe(true);
  });

  it('two more villagers have something to say that follows progress', () => {
    const s = createState();
    expect(talk(s, 'tomas').lines[0]).toMatch(/Maren/);
    expect(talk(s, 'bryn').lines[0]).toMatch(/shield/);
    s.shield = true;
    expect(talk(s, 'bryn').lines[0]).toMatch(/Space/);
  });

  it('after the ending the villagers thank the hero', () => {
    const s = createState();
    s.ended = true;
    expect(talk(s, 'maren').lines[0]).toMatch(/sleeps easy/);
    expect(talk(s, 'tomas').lines[0]).toMatch(/Thank you/);
  });
});

describe('quest log', () => {
  it('lists only quests that were taken, with progress while active', () => {
    const s = createState();
    expect(questLog(s)).toEqual([]);
    acceptQuest(s, 'slimes');
    recordKill(s, 'slime');
    const log = questLog(s);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ id: 'slimes', status: 'active', progress: [['slime', 1, 5]] });
  });
});
