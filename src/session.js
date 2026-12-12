import { createState } from './game/rules.js';
import { loadGame, saveGame } from './game/save.js';

// Mutable run-time state shared by scenes. `state` is the saved game;
// the rest is not persisted.
export const session = {
  state: createState(),
  ui: null,
  modal: null, // 'dialogue' | 'shop' | 'pause' | 'log' | 'over' | null; scenes freeze while set
  world: null,
};

export function startNewGame() {
  session.state = createState();
  session.modal = null;
}

export function continueGame() {
  const s = loadGame();
  if (!s) return false;
  session.state = s;
  session.modal = null;
  return true;
}

export function autosave() {
  const w = session.world;
  if (w && w.player && w.player.active) {
    session.state.x = Math.round(w.player.x);
    session.state.y = Math.round(w.player.y);
  }
  return saveGame(session.state);
}

const MUTE_KEY = 'hollowmere-muted';
export function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
export function writeMuted(m) {
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* storage unavailable */ }
}
