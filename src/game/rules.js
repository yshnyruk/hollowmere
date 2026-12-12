// Pure game rules: no Phaser, no DOM. Units: hp is counted in half hearts
// (2 hp = 1 heart), so a hit of 1 costs half a heart.

export const MAX_LEVEL = 5;
// Total experience needed to reach level n, indexed by n (entries 0 and 1 are unused: level 1 starts at 0).
export const XP_FOR_LEVEL = [0, 0, 25, 65, 120, 200];
export const POTION_HEAL = 6;
export const POTION_PRICE = 10;
export const SHIELD_PRICE = 40;
export const GOLD_LOSS_FRACTION = 0.25;
export const SWORD_UPGRADE_BONUS = 2;

export const ENEMIES = {
  slime: { hp: 4, touch: 1, xp: 5, gold: [1, 3], speed: 22 },
  rat: { hp: 3, touch: 1, xp: 5, gold: [1, 3], speed: 52 },
  ghost: { hp: 5, touch: 2, xp: 8, gold: [2, 5], speed: 30 },
  bat: { hp: 3, touch: 1, xp: 6, gold: [1, 4], speed: 48 },
  spider: { hp: 8, touch: 2, xp: 10, gold: [2, 6], speed: 34 },
  warlock: { hp: 50, touch: 2, xp: 60, gold: [50, 50], speed: 28 },
};

export const QUESTS = {
  slimes: {
    id: 'slimes',
    title: 'Whisperwood Trouble',
    giver: 'maren',
    goal: 'Defeat 5 slimes in Whisperwood, then report to Elder Maren.',
    need: { slime: 5 },
    reward: { gold: 40, xp: 30 },
  },
  hammer: {
    id: 'hammer',
    title: "Hob's Lost Hammer",
    giver: 'hob',
    goal: "Find Hob's hammer deep in Whisperwood and bring it back to him.",
    item: 'hammer',
    reward: { gold: 15, xp: 25 },
  },
  warlock: {
    id: 'warlock',
    title: 'The Warlock of Ashen Keep',
    giver: 'maren',
    requires: 'slimes',
    goal: 'Find the key in Ashen Keep and defeat the Warlock Vexmoor.',
    reward: { gold: 100, xp: 0 },
  },
};

export function createState() {
  return {
    version: 1,
    level: 1,
    xp: 0,
    hp: 6,
    gold: 0,
    potions: 0,
    shield: false,
    swordTier: 0,
    hasHammer: false,
    hasKey: false,
    kills: { slime: 0, bat: 0, spider: 0 },
    quests: {},
    questBase: {},
    bossDefeated: false,
    ended: false,
    map: 'village',
    x: null,
    y: null,
  };
}

export function levelForXp(xp) {
  let level = 1;
  for (let l = 2; l <= MAX_LEVEL; l++) if (xp >= XP_FOR_LEVEL[l]) level = l;
  return level;
}

export function maxHp(level) {
  return 6 + 2 * (level - 1);
}

export function attackPower(state) {
  const levelBonus = (state.level >= 3 ? 1 : 0) + (state.level >= 5 ? 1 : 0);
  return 2 + levelBonus + (state.swordTier > 0 ? SWORD_UPGRADE_BONUS : 0);
}

export function damageAfterShield(raw, state) {
  return Math.max(1, raw - (state.shield ? 1 : 0));
}

export function takeDamage(state, raw) {
  const dmg = damageAfterShield(raw, state);
  state.hp = Math.max(0, state.hp - dmg);
  return { dmg, dead: state.hp === 0 };
}

export function gainXp(state, amount) {
  const before = state.level;
  state.xp += amount;
  state.level = levelForXp(state.xp);
  const gained = state.level - before;
  if (gained > 0) state.hp = maxHp(state.level);
  return gained;
}

export function usePotion(state) {
  if (state.potions <= 0) return { ok: false, reason: 'none' };
  const cap = maxHp(state.level);
  if (state.hp >= cap) return { ok: false, reason: 'full' };
  state.potions -= 1;
  state.hp = Math.min(cap, state.hp + POTION_HEAL);
  return { ok: true };
}

export const SHOP_ITEMS = {
  potion: { id: 'potion', name: 'Healing potion', price: POTION_PRICE, blurb: 'Restores 3 hearts' },
  shield: { id: 'shield', name: 'Wooden shield', price: SHIELD_PRICE, blurb: 'Blocks 1 damage per hit' },
};

export function buyItem(state, itemId) {
  const item = SHOP_ITEMS[itemId];
  if (!item) return { ok: false, reason: 'unknown' };
  if (itemId === 'shield' && state.shield) return { ok: false, reason: 'owned' };
  if (itemId === 'potion' && state.potions >= 9) return { ok: false, reason: 'full-bag' };
  if (state.gold < item.price) return { ok: false, reason: 'gold' };
  state.gold -= item.price;
  if (itemId === 'potion') state.potions += 1;
  else state.shield = true;
  return { ok: true };
}

export function goldLostOnDeath(gold) {
  return Math.floor(gold * GOLD_LOSS_FRACTION);
}

export function applyGameOver(state) {
  const lost = goldLostOnDeath(state.gold);
  state.gold -= lost;
  state.hp = maxHp(state.level);
  state.map = 'village';
  state.x = null;
  state.y = null;
  return lost;
}

export function questStatus(state, id) {
  return state.quests[id] || 'none';
}

export function canAccept(state, id) {
  const q = QUESTS[id];
  if (!q || questStatus(state, id) !== 'none') return false;
  return !q.requires || questStatus(state, q.requires) === 'done';
}

export function acceptQuest(state, id) {
  if (!canAccept(state, id)) return false;
  state.quests[id] = 'active';
  // Only kills made after accepting count toward a quest.
  state.questBase[id] = { ...state.kills };
  return true;
}

export function questProgress(state, id) {
  const q = QUESTS[id];
  if (q.need) {
    const parts = Object.entries(q.need).map(([type, n]) => [type, Math.min(state.kills[type] - (state.questBase[id]?.[type] ?? 0), n), n]);
    return { done: parts.every(([, have, n]) => have >= n), parts };
  }
  if (q.item === 'hammer') return { done: state.hasHammer, parts: [['hammer', state.hasHammer ? 1 : 0, 1]] };
  if (id === 'warlock') return { done: state.bossDefeated, parts: [['key', state.hasKey ? 1 : 0, 1], ['warlock', state.bossDefeated ? 1 : 0, 1]] };
  return { done: false, parts: [] };
}

export function recordKill(state, type) {
  if (type in state.kills) state.kills[type] += 1;
}

export function completeQuest(state, id) {
  if (questStatus(state, id) !== 'active' || !questProgress(state, id).done) return null;
  const q = QUESTS[id];
  state.quests[id] = 'done';
  state.gold += q.reward.gold;
  const levels = gainXp(state, q.reward.xp);
  if (id === 'hammer') state.swordTier = 1;
  return { gold: q.reward.gold, xp: q.reward.xp, levels };
}

export function activeQuests(state) {
  return Object.keys(QUESTS).filter((id) => questStatus(state, id) === 'active');
}
