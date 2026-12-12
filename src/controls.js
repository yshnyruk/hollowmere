// One input surface for keyboard and touch. Scenes read held directions each
// frame and consume one-shot actions; edges live for a single frame.
const held = { up: false, down: false, left: false, right: false };
const edges = new Set();

const HOLD_KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
const EDGE_KEYS = {
  Space: ['attack', 'confirm'], KeyE: ['talk', 'confirm'], Enter: ['talk', 'confirm'],
  Escape: ['pause', 'cancel'], KeyP: ['pause'], KeyQ: ['potion'], KeyM: ['mute'],
  ArrowUp: ['navUp'], KeyW: ['navUp'], ArrowDown: ['navDown'], KeyS: ['navDown'],
  ArrowLeft: ['navLeft'], KeyA: ['navLeft'], ArrowRight: ['navRight'], KeyD: ['navRight'],
};
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export const controls = {
  held,
  press(...names) { names.forEach((n) => edges.add(n)); },
  consume(name) { return edges.delete(name); },
  has(name) { return edges.has(name); },
  setHeld(name, on) { held[name] = on; },
  releaseAll() { for (const k of Object.keys(held)) held[k] = false; },
  endFrame() { edges.clear(); },
};

export function installKeyboard(target = window) {
  target.addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (HOLD_KEYS[e.code]) held[HOLD_KEYS[e.code]] = true;
    if (!e.repeat && EDGE_KEYS[e.code]) controls.press(...EDGE_KEYS[e.code]);
  });
  target.addEventListener('keyup', (e) => {
    if (HOLD_KEYS[e.code]) held[HOLD_KEYS[e.code]] = false;
  });
  // Releasing every key on blur stops the hero walking on after Alt-Tab.
  target.addEventListener('blur', () => controls.releaseAll());
}

// Wires the DOM touch buttons from index.html. Pointer events cover finger,
// pen and mouse, and each button tracks its own pointer so two fingers work.
export function installTouchButtons(root = document) {
  for (const btn of root.querySelectorAll('[data-hold]')) {
    const name = btn.dataset.hold;
    const on = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); controls.setHeld(name, true); btn.classList.add('on'); };
    const off = () => { controls.setHeld(name, false); btn.classList.remove('on'); };
    btn.addEventListener('pointerdown', on);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, off);
    // The d-pad also drives menus, so a tap is a navigation edge.
    btn.addEventListener('pointerdown', () => controls.press('nav' + name[0].toUpperCase() + name.slice(1)));
  }
  for (const btn of root.querySelectorAll('[data-press]')) {
    const name = btn.dataset.press;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('on');
      if (name === 'attack') controls.press('attack', 'confirm');
      else if (name === 'talk') controls.press('talk', 'confirm');
      else controls.press(name);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => btn.classList.remove('on'));
  }
}

export function wantsTouchControls() {
  const q = new URLSearchParams(location.search);
  if (q.get('touch') === '1') return true;
  if (q.get('touch') === '0') return false;
  return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}
