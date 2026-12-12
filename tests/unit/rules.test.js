import { describe, it, expect } from 'vitest';
import {
  createState, levelForXp, maxHp, gainXp, attackPower, takeDamage, usePotion, buyItem, applyGameOver, goldLostOnDeath,
  acceptQuest, canAccept, completeQuest, questProgress, recordKill, SHOP_ITEMS, MAX_LEVEL,
} from '../../src/game/rules.js';

// Intent: "hearts, gold, experience to level 5" (captain's brief).
describe('hearts and damage', () => {
  it('a new hero has 3 hearts (6 half-hearts)', () => {
    const s = createState();
    expect(s.hp).toBe(6);
    expect(maxHp(s.level)).toBe(6);
  });

  it('damage lowers hp and reports death at zero', () => {
    const s = createState();
    expect(takeDamage(s, 2)).toEqual({ dmg: 2, dead: false });
    expect(s.hp).toBe(4);
    expect(takeDamage(s, 2).dead).toBe(false);
    expect(takeDamage(s, 2)).toEqual({ dmg: 2, dead: true });
    expect(s.hp).toBe(0);
  });

  // Intent: "potions and a shield in the shop" - the shield must matter.
  it('a shield blocks 1 damage per hit but never below 1', () => {
    const s = createState();
    s.shield = true;
    expect(takeDamage(s, 2).dmg).toBe(1);
    expect(takeDamage(s, 1).dmg).toBe(1);
    expect(s.hp).toBe(4);
  });

  it('a potion heals 3 hearts without exceeding the cap and is refused at full health', () => {
    const s = createState();
    s.hp = 1; s.potions = 2;
    expect(usePotion(s)).toEqual({ ok: true });
    expect(s.hp).toBe(6); // 1 + 6 capped at 6
    expect(usePotion(s)).toEqual({ ok: false, reason: 'full' });
    expect(s.potions).toBe(1);
    s.hp = 0; s.potions = 0;
    expect(usePotion(s)).toEqual({ ok: false, reason: 'none' });
  });
});

describe('experience to level 5', () => {
  it('reaches each level at its threshold and stops at 5', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(24)).toBe(1);
    expect(levelForXp(25)).toBe(2);
    expect(levelForXp(64)).toBe(2);
    expect(levelForXp(65)).toBe(3);
    expect(levelForXp(120)).toBe(4);
    expect(levelForXp(199)).toBe(4);
    expect(levelForXp(200)).toBe(5);
    expect(levelForXp(100000)).toBe(MAX_LEVEL);
  });

  it('levelling up grants hearts and restores full health', () => {
    const s = createState();
    takeDamage(s, 3);
    expect(gainXp(s, 25)).toBe(1);
    expect(s.level).toBe(2);
    expect(s.hp).toBe(maxHp(2));
    expect(maxHp(2)).toBe(8);
    expect(maxHp(5)).toBe(14);
  });

  it('one big reward can skip levels and reports how many', () => {
    const s = createState();
    expect(gainXp(s, 200)).toBe(4);
    expect(s.level).toBe(5);
  });

  it('attack power grows at levels 3 and 5 and by 2 with the reforged sword', () => {
    const s = createState();
    expect(attackPower(s)).toBe(2);
    s.level = 3; expect(attackPower(s)).toBe(3);
    s.level = 5; expect(attackPower(s)).toBe(4);
    s.swordTier = 1; expect(attackPower(s)).toBe(6);
  });
});

describe('shop', () => {
  it('buys a potion for 10 gold', () => {
    const s = createState(); s.gold = 25;
    expect(buyItem(s, 'potion')).toEqual({ ok: true });
    expect(s.gold).toBe(15);
    expect(s.potions).toBe(1);
    expect(SHOP_ITEMS.potion.price).toBe(10);
  });

  it('refuses a purchase without enough gold and leaves gold untouched', () => {
    const s = createState(); s.gold = 9;
    expect(buyItem(s, 'potion')).toEqual({ ok: false, reason: 'gold' });
    expect(s.gold).toBe(9);
    expect(s.potions).toBe(0);
    s.gold = 39;
    expect(buyItem(s, 'shield').reason).toBe('gold');
  });

  it('sells the shield once', () => {
    const s = createState(); s.gold = 100;
    expect(buyItem(s, 'shield')).toEqual({ ok: true });
    expect(s.shield).toBe(true);
    expect(s.gold).toBe(60);
    expect(buyItem(s, 'shield')).toEqual({ ok: false, reason: 'owned' });
    expect(s.gold).toBe(60);
  });

  it('caps the potion bag at 9', () => {
    const s = createState(); s.gold = 500; s.potions = 9;
    expect(buyItem(s, 'potion').reason).toBe('full-bag');
  });
});

// Intent: "game over returns to the village with some gold lost".
describe('game over', () => {
  it('loses a quarter of the gold (rounded down), heals fully and returns to the village', () => {
    const s = createState();
    s.level = 3; s.gold = 87; s.hp = 0; s.map = 'keep2'; s.x = 100; s.y = 80;
    expect(goldLostOnDeath(87)).toBe(21);
    expect(applyGameOver(s)).toBe(21);
    expect(s.gold).toBe(66);
    expect(s.hp).toBe(maxHp(3));
    expect(s.map).toBe('village');
    expect(s.x).toBeNull();
  });

  it('loses nothing when the purse is empty or tiny', () => {
    const s = createState(); s.gold = 3;
    expect(applyGameOver(s)).toBe(0);
    expect(s.gold).toBe(3);
  });

  it('keeps quests, items and xp', () => {
    const s = createState(); s.gold = 40; s.xp = 33; s.level = 2; s.shield = true; s.hasHammer = true; s.quests.slimes = 'active';
    applyGameOver(s);
    expect(s.xp).toBe(33);
    expect(s.shield).toBe(true);
    expect(s.hasHammer).toBe(true);
    expect(s.quests.slimes).toBe('active');
  });
});

// Intent: "quest log" and the three quests in the brief.
describe('quests', () => {
  it('only counts slimes beaten after the quest was accepted', () => {
    const s = createState();
    recordKill(s, 'slime'); recordKill(s, 'slime');
    expect(acceptQuest(s, 'slimes')).toBe(true);
    for (let i = 0; i < 4; i++) recordKill(s, 'slime');
    expect(questProgress(s, 'slimes')).toEqual({ done: false, parts: [['slime', 4, 5]] });
    recordKill(s, 'slime');
    expect(questProgress(s, 'slimes').done).toBe(true);
    recordKill(s, 'bat');
    expect(questProgress(s, 'slimes').parts[0][1]).toBe(5);
  });

  it('cannot be handed in until finished, then pays gold and xp once', () => {
    const s = createState();
    acceptQuest(s, 'slimes');
    expect(completeQuest(s, 'slimes')).toBeNull();
    for (let i = 0; i < 5; i++) recordKill(s, 'slime');
    expect(completeQuest(s, 'slimes')).toEqual({ gold: 40, xp: 30, levels: 1 });
    expect(s.gold).toBe(40);
    expect(s.level).toBe(2);
    expect(s.quests.slimes).toBe('done');
    expect(completeQuest(s, 'slimes')).toBeNull();
    expect(acceptQuest(s, 'slimes')).toBe(false);
  });

  it('the Warlock quest unlocks only after the slime quest is done', () => {
    const s = createState();
    expect(canAccept(s, 'warlock')).toBe(false);
    expect(acceptQuest(s, 'warlock')).toBe(false);
    acceptQuest(s, 'slimes');
    for (let i = 0; i < 5; i++) recordKill(s, 'slime');
    completeQuest(s, 'slimes');
    expect(canAccept(s, 'warlock')).toBe(true);
  });

  // Intent: "Hob's lost hammer, which upgrades the sword".
  it('returning the hammer upgrades the sword', () => {
    const s = createState();
    acceptQuest(s, 'hammer');
    expect(completeQuest(s, 'hammer')).toBeNull();
    s.hasHammer = true;
    const before = attackPower(s);
    expect(completeQuest(s, 'hammer')).toMatchObject({ gold: 15, xp: 25 });
    expect(s.swordTier).toBe(1);
    expect(attackPower(s)).toBe(before + 2);
  });

  it('the Warlock quest needs both the key and the boss', () => {
    const s = createState();
    s.quests.slimes = 'done';
    acceptQuest(s, 'warlock');
    s.hasKey = true;
    expect(questProgress(s, 'warlock')).toEqual({ done: false, parts: [['key', 1, 1], ['warlock', 0, 1]] });
    s.bossDefeated = true;
    expect(completeQuest(s, 'warlock')).toMatchObject({ gold: 100 });
  });
});
