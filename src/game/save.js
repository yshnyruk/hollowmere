import { createState } from './rules.js';

export const SAVE_KEY = 'hollowmere-save-v1';

// storage defaults to window.localStorage; tests pass a stand-in with the
// same getItem/setItem/removeItem interface.
function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function serialize(state) {
  return JSON.stringify(state);
}

// Returns a full state or null when the data is missing, corrupt, or from
// another save version, so Continue never loads a broken game.
export function deserialize(text) {
  if (!text) return null;
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return null;
  const base = createState();
  const merged = { ...base, ...raw, kills: { ...base.kills, ...raw.kills }, quests: { ...raw.quests }, questBase: { ...raw.questBase } };
  for (const k of ['level', 'xp', 'hp', 'gold', 'potions', 'swordTier']) {
    if (!Number.isFinite(merged[k])) return null;
  }
  if (merged.level < 1 || merged.level > 5) return null;
  return merged;
}

export function saveGame(state, storage = defaultStorage()) {
  try { storage?.setItem(SAVE_KEY, serialize(state)); return true; } catch { return false; }
}

export function loadGame(storage = defaultStorage()) {
  try { return deserialize(storage?.getItem(SAVE_KEY)); } catch { return null; }
}

export function clearSave(storage = defaultStorage()) {
  try { storage?.removeItem(SAVE_KEY); } catch { /* storage unavailable */ }
}

export function hasSave(storage = defaultStorage()) {
  return loadGame(storage) !== null;
}
